import { useCallback, useEffect, useRef, useState } from 'react';
import { getGameAdapter } from '../engine/gameRegistry';
import { AI_DIFFICULTY_META, buildAiOpponents } from '../games/monopoly/aiEngine';
import { createDemoFamilyRoom } from '../games/monopoly/demoGame';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import {
  fetchAuthState,
  loginFamilyProfile,
  logoutFamilyProfile,
  registerFamilyProfile,
  removePushSubscriptionFromServer,
  savePushSubscriptionToServer,
  updateFamilyProfile,
} from '../services/authService';
import { roomStorage, type MonopolyRoom } from '../services/roomStorage';
import type {
  ActivityEvent,
  AiDifficulty,
  ChatMessage,
  PlayerSetup,
  PublicProfileSummary,
  UserProfile,
} from '../types/core';
import { subscribeBrowserToPush } from '../utils/whatsapp';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getInitialRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim().toUpperCase();
    return code && code.length >= 2 ? code : null;
  } catch {
    return null;
  }
}

function syncUrlRoomCode(code: string | null) {
  try {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('room', code);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore in restricted environments
  }
}

function getSeatStorageKey(roomCode: string): string {
  return `family-tycoon:seat:${roomCode.trim().toUpperCase()}`;
}

function readClaimedSeat(roomCode: string | undefined): string | null {
  if (!roomCode) return null;
  try {
    return window.localStorage.getItem(getSeatStorageKey(roomCode));
  } catch {
    return null;
  }
}

function writeClaimedSeat(roomCode: string, playerId: string | null): void {
  try {
    const key = getSeatStorageKey(roomCode);
    if (playerId) {
      window.localStorage.setItem(key, playerId);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore restricted storage
  }
}

export interface ToastNotice {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export type SyncStatus = 'connecting' | 'synced' | 'local';

export function useGameStore() {
  const [rooms, setRooms] = useState<MonopolyRoom[]>(() => {
    const existing = roomStorage.listRooms();
    if (existing.length > 0) return existing;
    const demo = createDemoFamilyRoom();
    roomStorage.saveRoom(demo);
    return [demo];
  });

  const [invitedRoomCode] = useState<string | null>(() => getInitialRoomCodeFromUrl());
  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => {
    const urlCode = getInitialRoomCodeFromUrl();
    if (urlCode === 'LNDN') return 'room-demo-sunday';
    if (urlCode) {
      const existing = roomStorage.listRooms();
      const match = existing.find((r) => r.code.toUpperCase() === urlCode);
      if (match) return match.id;
    }
    return null;
  });

  const [demoGuestMode, setDemoGuestMode] = useState<boolean>(
    () => getInitialRoomCodeFromUrl() === 'LNDN'
  );

  // Auth & Family Profile state
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [profilesSummary, setProfilesSummary] = useState<PublicProfileSummary[]>([]);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);

  // Used inside the LNDN Demo Sandbox (supports both Pass-and-Play and device seat lock)
  const [claimedSeatsByCode, setClaimedSeatsByCode] = useState<Record<string, string | null>>({});
  const [demoViewingPlayerId, setDemoViewingPlayerId] = useState<string>(() => {
    const existing = roomStorage.listRooms();
    const first = existing[0];
    const savedSeat = readClaimedSeat(first?.code);
    if (savedSeat && first?.state.players.some((p) => p.id === savedSeat)) {
      return savedSeat;
    }
    return first?.state.turn.activePlayerId ?? 'p-sarah';
  });

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [syncDriver, setSyncDriver] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const isPushingRef = useRef(false);
  const actionQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? null;

  const showToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      const id = `t-${Date.now()}`;
      setToast({ id, message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const upsertLocalRoom = useCallback((rawRoom: MonopolyRoom) => {
    const isLegacyDemo =
      rawRoom.code.toUpperCase() === 'LNDN' || rawRoom.id === 'room-demo-sunday';
    const room: MonopolyRoom =
      rawRoom.isDemo === undefined || !rawRoom.status
        ? { ...rawRoom, isDemo: rawRoom.isDemo ?? isLegacyDemo, status: rawRoom.status ?? 'active' }
        : rawRoom;
    roomStorage.saveRoom(room);
    setRooms((prev) => {
      const idx = prev.findIndex((r) => r.id === room.id || r.code === room.code);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = room;
        return next;
      }
      return [room, ...prev];
    });
  }, []);

  // Resolve seat lock:
  // - Real family rooms (!activeRoom.isDemo): ALWAYS locked to signed-in PIN profile
  // - Demo Sandbox (LNDN): optional device seat lock or Pass-and-Play
  const isRealLockedRoom = Boolean(activeRoom && !activeRoom.isDemo && currentUser);

  const rawDemoClaimedSeat =
    activeRoom && activeRoom.isDemo
      ? activeRoom.code in claimedSeatsByCode
        ? claimedSeatsByCode[activeRoom.code]
        : readClaimedSeat(activeRoom.code)
      : null;

  const claimedPlayerId = isRealLockedRoom
    ? currentUser?.id ?? null
    : activeRoom &&
      rawDemoClaimedSeat &&
      activeRoom.state.players.some((p) => p.id === rawDemoClaimedSeat)
    ? rawDemoClaimedSeat
    : null;

  const isSeatLocked = isRealLockedRoom || claimedPlayerId !== null;

  const effectiveViewingPlayerId = (() => {
    if (!activeRoom) return currentUser?.id ?? demoViewingPlayerId;
    if (isRealLockedRoom && currentUser) {
      return currentUser.id;
    }
    if (claimedPlayerId) {
      return claimedPlayerId;
    }
    if (activeRoom.state.players.some((p) => p.id === demoViewingPlayerId)) {
      return demoViewingPlayerId;
    }
    return activeRoom.state.turn.activePlayerId;
  })();

  const setViewingPlayerId = useCallback(
    (nextId: string) => {
      if (activeRoom && !activeRoom.isDemo) {
        showToast('Turns are locked to your signed-in family profile!', 'warning');
        return;
      }
      setDemoViewingPlayerId(nextId);
    },
    [activeRoom, showToast]
  );

  const claimSeat = useCallback(
    (playerId: string) => {
      if (!activeRoom) return;
      if (!activeRoom.isDemo) {
        showToast('Real family games are automatically locked to your PIN profile.', 'info');
        return;
      }
      const target = activeRoom.state.players.find((p) => p.id === playerId);
      if (!target) return;
      writeClaimedSeat(activeRoom.code, playerId);
      setClaimedSeatsByCode((prev) => ({ ...prev, [activeRoom.code]: playerId }));
      setDemoViewingPlayerId(playerId);
      showToast(`Locked this device to ${target.token} ${target.name}`, 'success');
    },
    [activeRoom, showToast]
  );

  const enablePassAndPlay = useCallback(() => {
    if (!activeRoom) return;
    if (!activeRoom.isDemo) {
      showToast('Pass-and-Play is only available in the Demo Sandbox.', 'warning');
      return;
    }
    writeClaimedSeat(activeRoom.code, null);
    setClaimedSeatsByCode((prev) => ({ ...prev, [activeRoom.code]: null }));
    showToast('Pass-and-Play unlocked — anyone can switch seats on this device.', 'info');
  }, [activeRoom, showToast]);

  const persistDemoOrLocalRoom = useCallback(
    (updatedRoom: MonopolyRoom, syncKind: 'game' | 'social' = 'game') => {
      const expectedVersion = updatedRoom.version;
      const stamped: MonopolyRoom = {
        ...updatedRoom,
        version: (updatedRoom.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      upsertLocalRoom(stamped);

      if (updatedRoom.isDemo && syncStatus === 'synced') {
        isPushingRef.current = true;
        void roomStorage
          .pushCloudRoom(stamped, { expectedVersion, kind: syncKind })
          .then((res) => {
            isPushingRef.current = false;
            if (!res) return;
            if (res.driver) setSyncDriver(res.driver);
            setSyncStatus('synced');
            if (res.conflict && res.room) {
              upsertLocalRoom(res.room);
              showToast('Another family member just moved — synced latest board!', 'warning');
            } else if (res.room) {
              upsertLocalRoom(res.room);
            }
          });
      }
    },
    [upsertLocalRoom, showToast, syncStatus]
  );

  // Bootstrap auth + cloud rooms + ?room=CODE invite deep-link
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const [auth, cloudList] = await Promise.all([
        fetchAuthState(),
        roomStorage.fetchCloudRooms(),
      ]);
      if (cancelled) return;

      setCurrentUser(auth.profile);
      setProfilesSummary(auth.profilesSummary);
      setVapidPublicKey(auth.vapidPublicKey);
      setAuthReady(true);

      if (invitedRoomCode) {
        const fetched = await roomStorage.fetchCloudRoom(invitedRoomCode);
        if (!cancelled && fetched?.room) {
          setSyncStatus('synced');
          if (fetched.driver) setSyncDriver(fetched.driver);
          upsertLocalRoom(fetched.room);
          if (auth.profile || fetched.room.isDemo) {
            setActiveRoomId(fetched.room.id);
          }
        }
      }

      if (!cloudList) {
        setSyncStatus('local');
        return;
      }

      setSyncStatus('synced');
      setSyncDriver(cloudList.driver);

      if (cloudList.rooms.length === 0) {
        const demo = createDemoFamilyRoom();
        const seeded = await roomStorage.pushCloudRoom(demo);
        if (!cancelled && seeded?.room) upsertLocalRoom(seeded.room);
        return;
      }

      for (const remoteRoom of cloudList.rooms) {
        upsertLocalRoom(remoteRoom);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [invitedRoomCode, upsertLocalRoom]);

  // Keep browser URL synced with active room code for easy sharing
  useEffect(() => {
    syncUrlRoomCode(activeRoom?.code ?? null);
  }, [activeRoom?.code]);

  // Live multi-device polling every 3.5s (multiplayer active rooms & waiting rooms)
  useEffect(() => {
    if (!activeRoom || activeRoom.isSoloAi || syncStatus === 'local') return;
    const code = activeRoom.code;
    const latestUpdatedAt = activeRoom.updatedAt;

    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || isPushingRef.current) return;
      void roomStorage.fetchCloudRoom(code, latestUpdatedAt).then((res) => {
        if (!res) return;
        setSyncStatus('synced');
        if (res.driver) setSyncDriver(res.driver);
        if (res.room && res.room.updatedAt !== latestUpdatedAt) {
          upsertLocalRoom(res.room);
        }
      });
    }, 3500);

    return () => window.clearInterval(interval);
  }, [activeRoom, syncStatus, upsertLocalRoom]);

  // Periodically refresh Lobby room list when in Lobby so new family rooms appear
  useEffect(() => {
    if (activeRoom || syncStatus === 'local' || !currentUser) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void roomStorage.fetchCloudRooms().then((res) => {
        if (!res) return;
        for (const r of res.rooms) upsertLocalRoom(r);
      });
    }, 6000);
    return () => window.clearInterval(interval);
  }, [activeRoom, syncStatus, currentUser, upsertLocalRoom]);

  // Auth actions
  const handlePostAuthRedirect = useCallback(
    async (profile: UserProfile) => {
      setDemoGuestMode(false);
      // Refresh rooms now that we are authenticated so private Solo vs AI rooms load immediately
      const cloudList = await roomStorage.fetchCloudRooms();
      if (cloudList?.rooms) {
        for (const r of cloudList.rooms) upsertLocalRoom(r);
      }
      if (invitedRoomCode) {
        const remote = await roomStorage.fetchCloudRoom(invitedRoomCode);
        if (remote?.room) {
          upsertLocalRoom(remote.room);
          setActiveRoomId(remote.room.id);
          // Auto-join waiting room when arriving via invite link
          if (
            remote.room.status === 'waiting' &&
            !(remote.room.lobbyPlayers ?? []).some((p) => p.id === profile.id)
          ) {
            const joined = await roomStorage.postRoomAction(remote.room.code, {
              action: 'join',
            });
            if (joined?.room) upsertLocalRoom(joined.room);
          }
          return;
        }
      }
      setActiveRoomId(null);
    },
    [invitedRoomCode, upsertLocalRoom]
  );

  const login = useCallback(
    async (input: { profileId?: string; name?: string; pin: string }) => {
      const res = await loginFamilyProfile(input);
      if (res.ok && res.profile) {
        setCurrentUser(res.profile);
        if (res.profilesSummary) setProfilesSummary(res.profilesSummary);
        showToast(`Welcome back, ${res.profile.token} ${res.profile.name}!`, 'success');
        await handlePostAuthRedirect(res.profile);
      }
      return { ok: res.ok, error: res.error };
    },
    [handlePostAuthRedirect, showToast]
  );

  const register = useCallback(
    async (input: {
      name: string;
      pin: string;
      token: string;
      color: string;
      whatsappNumber?: string;
    }) => {
      const res = await registerFamilyProfile(input);
      if (res.ok && res.profile) {
        setCurrentUser(res.profile);
        if (res.profilesSummary) setProfilesSummary(res.profilesSummary);
        showToast(`Profile ready! Welcome, ${res.profile.token} ${res.profile.name}!`, 'success');
        await handlePostAuthRedirect(res.profile);
      }
      return { ok: res.ok, error: res.error };
    },
    [handlePostAuthRedirect, showToast]
  );

  const updateProfile = useCallback(
    async (input: { token: string; color: string; whatsappNumber: string }) => {
      const res = await updateFamilyProfile(input);
      if (res.ok && res.profile) {
        setCurrentUser(res.profile);
        if (res.profilesSummary) setProfilesSummary(res.profilesSummary);
        showToast('Saved profile changes!', 'success');
      } else if (res.error) {
        showToast(res.error, 'error');
      }
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    await logoutFamilyProfile();
    setCurrentUser(null);
    setDemoGuestMode(false);
    setActiveRoomId(null);
    showToast('Signed out.', 'info');
  }, [showToast]);

  const enablePushAlerts = useCallback(async () => {
    if (!vapidPublicKey) {
      showToast('Push alerts are available on the live hosted app.', 'info');
      return;
    }
    try {
      const sub = await subscribeBrowserToPush(vapidPublicKey);
      const res = await savePushSubscriptionToServer(sub);
      if (res.ok && res.profile) {
        setCurrentUser(res.profile);
        showToast('🔔 Turn Push Alerts enabled on this device!', 'success');
      } else {
        showToast(res.error ?? 'Could not enable push alerts.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not enable push alerts.', 'warning');
    }
  }, [vapidPublicKey, showToast]);

  const disablePushAlerts = useCallback(async () => {
    const res = await removePushSubscriptionFromServer();
    if (res.ok && res.profile) {
      setCurrentUser(res.profile);
      showToast('Muted push alerts on this profile.', 'info');
    }
  }, [showToast]);

  const openDemoSandbox = useCallback(() => {
    setDemoGuestMode(true);
    const existingDemo = rooms.find((r) => r.code === 'LNDN');
    if (existingDemo) {
      setActiveRoomId(existingDemo.id);
    } else {
      const demo = createDemoFamilyRoom();
      upsertLocalRoom(demo);
      setActiveRoomId(demo.id);
    }
  }, [rooms, upsertLocalRoom]);

  // Create a real Waiting Room lobby (anyone logged in can start a game & share the 4-char code!)
  const createLobbyRoom = useCallback(
    async (name: string, rules: MonopolyHouseRules) => {
      if (!currentUser) {
        showToast('Sign in to start a family game room.', 'warning');
        return null;
      }

      isPushingRef.current = true;
      const cloudRes = await roomStorage.createCloudLobby(name, rules);
      isPushingRef.current = false;

      if (cloudRes?.room) {
        setSyncStatus('synced');
        if (cloudRes.driver) setSyncDriver(cloudRes.driver);
        upsertLocalRoom(cloudRes.room);
        setActiveRoomId(cloudRes.room.id);
        showToast(`Opened "${cloudRes.room.name}" — Share code ${cloudRes.room.code}!`, 'success');
        return cloudRes.room;
      }
      if (cloudRes?.error) {
        showToast(cloudRes.error, 'error');
        return null;
      }

      // Offline local dev fallback
      const adapter = getGameAdapter<MonopolyGameState, MonopolyAction, MonopolyHouseRules>(
        'monopoly'
      );
      const hostPlayer: PlayerSetup = {
        id: currentUser.id,
        name: currentUser.name,
        initials: currentUser.initials,
        token: currentUser.token,
        color: currentUser.color,
      };
      const { state } = adapter.createInitialState([hostPlayer], rules);
      const now = new Date().toISOString();
      const code = generateRoomCode();
      const localRoom: MonopolyRoom = {
        id: `room-${Date.now().toString(36)}`,
        code,
        name: name.trim() || `${currentUser.name}'s London Game`,
        gameId: 'monopoly',
        status: 'waiting',
        hostId: currentUser.id,
        isDemo: false,
        lobbyPlayers: [hostPlayer],
        playerWhatsapp: currentUser.whatsappNumber
          ? { [currentUser.id]: currentUser.whatsappNumber }
          : {},
        createdAt: now,
        updatedAt: now,
        rules,
        state,
        activityLog: [
          {
            id: `evt-open-${Date.now()}`,
            timestamp: now,
            type: 'system',
            actorId: currentUser.id,
            message: `${currentUser.name} opened "${name.trim() || 'Family Game'}" (Code ${code}).`,
          },
        ],
        chatMessages: [],
      };
      upsertLocalRoom(localRoom);
      setActiveRoomId(localRoom.id);
      showToast(`Created "${localRoom.name}" (Code: ${code})`, 'success');
      return localRoom;
    },
    [currentUser, showToast, upsertLocalRoom]
  );

  // Create an instant Solo vs AI Room (Casual / Serious / Tycoon)
  const createSoloAiRoom = useCallback(
    async (
      name: string,
      rules: MonopolyHouseRules,
      aiDifficulty: AiDifficulty,
      aiCount: number
    ) => {
      if (!currentUser) {
        showToast('Sign in to start a Solo vs AI game.', 'warning');
        return null;
      }

      isPushingRef.current = true;
      const cloudRes = await roomStorage.createCloudSoloAiRoom(
        name,
        rules,
        aiDifficulty,
        aiCount
      );
      isPushingRef.current = false;

      if (cloudRes?.room) {
        setSyncStatus('synced');
        if (cloudRes.driver) setSyncDriver(cloudRes.driver);
        upsertLocalRoom(cloudRes.room);
        setActiveRoomId(cloudRes.room.id);
        const diffMeta = AI_DIFFICULTY_META[aiDifficulty];
        showToast(`🤖 Started Solo vs ${diffMeta.label} AI! Your roll first.`, 'success');
        return cloudRes.room;
      }
      if (cloudRes?.error) {
        showToast(cloudRes.error, 'error');
        return null;
      }

      // Offline local dev fallback
      const adapter = getGameAdapter<MonopolyGameState, MonopolyAction, MonopolyHouseRules>(
        'monopoly'
      );
      const hostPlayer: PlayerSetup = {
        id: currentUser.id,
        name: currentUser.name,
        initials: currentUser.initials,
        token: currentUser.token,
        color: currentUser.color,
        isAi: false,
      };
      const aiPlayers = buildAiOpponents(hostPlayer, aiCount, aiDifficulty);
      const allPlayers = [hostPlayer, ...aiPlayers];
      const { state, initialEvents } = adapter.createInitialState(allPlayers, {
        ...rules,
        turnTimerHours: 0,
      });
      const now = new Date().toISOString();
      const code = generateRoomCode();
      const diffMeta = AI_DIFFICULTY_META[aiDifficulty];
      const leadAi = aiPlayers[0];
      const greeting =
        aiDifficulty === 'tycoon'
          ? `Welcome to London, ${currentUser.name}! Don't expect any cheap deals at my table. 👑`
          : aiDifficulty === 'serious'
          ? `Ready for a proper match, ${currentUser.name}? Let's see who owns Mayfair first! 🎯`
          : `Hey ${currentUser.name}! Relaxed London game — good luck and have fun rolling! 🌱`;

      const localRoom: MonopolyRoom = {
        id: `room-ai-${Date.now().toString(36)}`,
        code,
        name: name.trim() || `${currentUser.name} vs ${diffMeta.label} AI`,
        gameId: 'monopoly',
        status: 'active',
        hostId: currentUser.id,
        isDemo: false,
        isSoloAi: true,
        aiDifficulty,
        lobbyPlayers: allPlayers,
        playerWhatsapp: {},
        createdAt: now,
        updatedAt: now,
        rules: { ...rules, turnTimerHours: 0 },
        state,
        activityLog: initialEvents,
        chatMessages: leadAi
          ? [
              {
                id: `chat-ai-intro-${Date.now()}`,
                senderId: leadAi.id,
                senderName: leadAi.name,
                senderColor: leadAi.color,
                text: greeting,
                timestamp: now,
              },
            ]
          : [],
      };
      upsertLocalRoom(localRoom);
      setActiveRoomId(localRoom.id);
      showToast(`🤖 Started Solo vs ${diffMeta.label} AI!`, 'success');
      return localRoom;
    },
    [currentUser, showToast, upsertLocalRoom]
  );

  // Waiting Room mutations
  const joinActiveRoom = useCallback(async () => {
    if (!activeRoom || !currentUser) return;
    isPushingRef.current = true;
    const res = await roomStorage.postRoomAction(activeRoom.code, { action: 'join' });
    isPushingRef.current = false;
    if (res?.room) {
      upsertLocalRoom(res.room);
      showToast(`Joined "${res.room.name}"!`, 'success');
    } else if (res?.error) {
      showToast(res.error, 'error');
    }
  }, [activeRoom, currentUser, showToast, upsertLocalRoom]);

  const leaveActiveRoom = useCallback(async () => {
    if (!activeRoom || !currentUser) return;
    isPushingRef.current = true;
    const res = await roomStorage.postRoomAction(activeRoom.code, { action: 'leave' });
    isPushingRef.current = false;
    if (res?.room) {
      upsertLocalRoom(res.room);
    }
    setActiveRoomId(null);
  }, [activeRoom, currentUser, upsertLocalRoom]);

  const startActiveRoom = useCallback(async () => {
    if (!activeRoom || !currentUser) return;
    isPushingRef.current = true;
    const res = await roomStorage.postRoomAction(activeRoom.code, { action: 'start' });
    isPushingRef.current = false;
    if (res?.room) {
      upsertLocalRoom(res.room);
      showToast('🎲 Game started! First player can roll now.', 'success');
    } else if (res?.error) {
      showToast(res.error, 'error');
    }
  }, [activeRoom, currentUser, showToast, upsertLocalRoom]);

  // Authoritative Game Action (strictly locked to signed-in profile in real rooms!)
  const dispatchGameAction = useCallback(
    (action: MonopolyAction): { ok: boolean; error?: string; events?: ActivityEvent[] } => {
      if (!activeRoom) return { ok: false, error: 'No active game room.' };
      const isRealCloudRoom = !activeRoom.isDemo && syncStatus === 'synced';

      // For Solo vs AI rooms, freeze dice roll once so optimistic UI and cloud save match 100%
      const resolvedAction: MonopolyAction =
        activeRoom.isSoloAi && action.type === 'ROLL_DICE' && !action.forcedDice
          ? {
              ...action,
              forcedDice: [
                Math.floor(Math.random() * 6) + 1,
                Math.floor(Math.random() * 6) + 1,
              ],
            }
          : action;

      // Always validate locally first for instant feedback
      const adapter = getGameAdapter<MonopolyGameState, MonopolyAction, MonopolyHouseRules>(
        activeRoom.gameId
      );
      const localResult = adapter.reduce(activeRoom.state, resolvedAction, activeRoom.rules);
      if (localResult.error) {
        showToast(localResult.error, 'error');
        return { ok: false, error: localResult.error };
      }

      const updatedRoom: MonopolyRoom = {
        ...activeRoom,
        status: localResult.state.turn.phase === 'GAME_OVER' ? 'finished' : activeRoom.status,
        updatedAt: new Date().toISOString(),
        state: localResult.state,
        activityLog: [...[...localResult.events].reverse(), ...activeRoom.activityLog].slice(0, 120),
      };

      if (isRealCloudRoom) {
        if (activeRoom.isSoloAi) {
          // Instant optimistic update for smooth AI pacing, serialized cleanly to cloud!
          upsertLocalRoom(updatedRoom);
        }
        const roomCode = activeRoom.code;
        const isSolo = Boolean(activeRoom.isSoloAi);
        actionQueueRef.current = actionQueueRef.current.then(async () => {
          isPushingRef.current = true;
          const res = await roomStorage.postRoomAction(roomCode, {
            action: 'game_action',
            gameAction: resolvedAction,
          });
          isPushingRef.current = false;
          if (res?.room && !isSolo) {
            upsertLocalRoom(res.room);
          } else if (res?.error) {
            showToast(res.error, 'error');
          }
        });
        return { ok: true, events: localResult.events };
      }

      // Demo sandbox or offline local mode
      persistDemoOrLocalRoom(updatedRoom, 'game');
      return { ok: true, events: localResult.events };
    },
    [activeRoom, syncStatus, showToast, upsertLocalRoom, persistDemoOrLocalRoom]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      if (!activeRoom) return;
      const trimmed = text.trim();
      if (!trimmed) return;

      const sender =
        (!activeRoom.isDemo && currentUser) ||
        activeRoom.state.players.find((p) => p.id === effectiveViewingPlayerId) ||
        activeRoom.state.players[0];
      if (!sender) return;

      const msg: ChatMessage = {
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: sender.id,
        senderName: sender.name,
        senderColor: sender.color,
        text: trimmed,
        timestamp: new Date().toISOString(),
      };

      const optimistic: MonopolyRoom = {
        ...activeRoom,
        updatedAt: new Date().toISOString(),
        chatMessages: [...activeRoom.chatMessages, msg].slice(-100),
      };
      upsertLocalRoom(optimistic);

      if (syncStatus === 'synced') {
        const roomCode = activeRoom.code;
        const demoActorId = activeRoom.isDemo ? effectiveViewingPlayerId : undefined;
        actionQueueRef.current = actionQueueRef.current.then(async () => {
          isPushingRef.current = true;
          const res = await roomStorage.postRoomAction(roomCode, {
            action: 'chat',
            text: trimmed,
            demoActorId,
          });
          isPushingRef.current = false;
          if (res?.room && !activeRoom.isSoloAi) upsertLocalRoom(res.room);
        });
      }
    },
    [activeRoom, currentUser, effectiveViewingPlayerId, syncStatus, upsertLocalRoom]
  );

  const sendAiChatMessage = useCallback(
    (aiPlayerId: string, text: string) => {
      if (!activeRoom) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      const aiSender = activeRoom.state.players.find((p) => p.id === aiPlayerId && p.isAi);
      if (!aiSender) return;

      const msg: ChatMessage = {
        id: `chat-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: aiSender.id,
        senderName: aiSender.name,
        senderColor: aiSender.color,
        text: trimmed,
        timestamp: new Date().toISOString(),
      };

      upsertLocalRoom({
        ...activeRoom,
        updatedAt: new Date().toISOString(),
        chatMessages: [...activeRoom.chatMessages, msg].slice(-100),
      });

      if (syncStatus === 'synced') {
        const roomCode = activeRoom.code;
        actionQueueRef.current = actionQueueRef.current.then(async () => {
          isPushingRef.current = true;
          await roomStorage.postRoomAction(roomCode, {
            action: 'chat',
            text: trimmed,
            aiSenderId: aiSender.id,
          });
          isPushingRef.current = false;
        });
      }
    },
    [activeRoom, syncStatus, upsertLocalRoom]
  );

  const nudgeActivePlayer = useCallback(async () => {
    if (!activeRoom) return;
    const activePlayer = activeRoom.state.players.find(
      (p) => p.id === activeRoom.state.turn.activePlayerId
    );
    if (!activePlayer) return;

    if (syncStatus === 'synced') {
      isPushingRef.current = true;
      const res = await roomStorage.postRoomAction(activeRoom.code, {
        action: 'nudge',
        demoActorId: activeRoom.isDemo ? effectiveViewingPlayerId : undefined,
      });
      isPushingRef.current = false;
      if (res?.room) {
        upsertLocalRoom(res.room);
        if ((res.pushSent ?? 0) > 0) {
          showToast(`🔔 Sent lock-screen push alert to ${activePlayer.name}!`, 'success');
        } else {
          showToast(
            `Posted nudge in chat for ${activePlayer.name} (tap WhatsApp to ping their phone!).`,
            'info'
          );
        }
        return;
      }
    }

    const sender =
      (!activeRoom.isDemo && currentUser) ||
      activeRoom.state.players.find((p) => p.id === effectiveViewingPlayerId) ||
      activeRoom.state.players[0];
    if (!sender) return;

    const now = new Date().toISOString();
    upsertLocalRoom({
      ...activeRoom,
      updatedAt: now,
      chatMessages: [
        ...activeRoom.chatMessages,
        {
          id: `chat-nudge-${Date.now()}`,
          senderId: sender.id,
          senderName: sender.name,
          senderColor: sender.color,
          text: `🔔 ${sender.name} nudged ${activePlayer.name}: Your turn is ready!`,
          timestamp: now,
          isNudge: true,
        },
      ].slice(-100),
    });
    showToast(`Nudge posted for ${activePlayer.name}!`, 'info');
  }, [activeRoom, currentUser, effectiveViewingPlayerId, showToast, syncStatus, upsertLocalRoom]);

  const toggleReaction = useCallback(
    (targetKind: 'event' | 'chat', itemId: string, emoji: string) => {
      if (!activeRoom) return;
      const actorId = effectiveViewingPlayerId;
      const updateMap = (current?: Record<string, string[]>) => {
        const next: Record<string, string[]> = { ...(current ?? {}) };
        const existing = next[emoji] ?? [];
        if (existing.includes(actorId)) {
          const filtered = existing.filter((id) => id !== actorId);
          if (filtered.length === 0) delete next[emoji];
          else next[emoji] = filtered;
        } else {
          next[emoji] = [...existing, actorId];
        }
        return next;
      };

      const optimistic: MonopolyRoom =
        targetKind === 'event'
          ? {
              ...activeRoom,
              updatedAt: new Date().toISOString(),
              activityLog: activeRoom.activityLog.map((e) =>
                e.id === itemId ? { ...e, reactions: updateMap(e.reactions) } : e
              ),
            }
          : {
              ...activeRoom,
              updatedAt: new Date().toISOString(),
              chatMessages: activeRoom.chatMessages.map((m) =>
                m.id === itemId ? { ...m, reactions: updateMap(m.reactions) } : m
              ),
            };
      upsertLocalRoom(optimistic);

      if (syncStatus === 'synced') {
        isPushingRef.current = true;
        void roomStorage
          .postRoomAction(activeRoom.code, {
            action: 'react',
            targetKind,
            itemId,
            emoji,
            demoActorId: activeRoom.isDemo ? effectiveViewingPlayerId : undefined,
          })
          .then((res) => {
            isPushingRef.current = false;
            if (res?.room) upsertLocalRoom(res.room);
          });
      }
    },
    [activeRoom, effectiveViewingPlayerId, syncStatus, upsertLocalRoom]
  );

  const joinRoomByCode = useCallback(
    async (code: string): Promise<boolean> => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return false;

      const remote = await roomStorage.fetchCloudRoom(normalized);
      if (remote?.room) {
        setSyncStatus('synced');
        if (remote.driver) setSyncDriver(remote.driver);
        upsertLocalRoom(remote.room);
        setActiveRoomId(remote.room.id);

        if (
          remote.room.status === 'waiting' &&
          currentUser &&
          !(remote.room.lobbyPlayers ?? []).some((p) => p.id === currentUser.id)
        ) {
          const joined = await roomStorage.postRoomAction(remote.room.code, { action: 'join' });
          if (joined?.room) upsertLocalRoom(joined.room);
        }

        showToast(`Opened "${remote.room.name}"`, 'success');
        return true;
      }

      const found = rooms.find((r) => r.code.toUpperCase() === normalized);
      if (!found) {
        showToast(`No room found with code "${normalized}". Double-check the 4 letters!`, 'warning');
        return false;
      }
      setActiveRoomId(found.id);
      showToast(`Opened "${found.name}"`, 'success');
      return true;
    },
    [rooms, currentUser, showToast, upsertLocalRoom]
  );

  const openRoom = useCallback(
    (roomId: string) => {
      const found = rooms.find((r) => r.id === roomId);
      if (!found) return;
      setActiveRoomId(found.id);
    },
    [rooms]
  );

  const leaveToLobby = useCallback(() => {
    setActiveRoomId(null);
    if (!currentUser) setDemoGuestMode(false);
  }, [currentUser]);

  const resetDemoRoom = useCallback(() => {
    const freshDemo = createDemoFamilyRoom();
    upsertLocalRoom(freshDemo);
    setActiveRoomId(freshDemo.id);
    if (syncStatus === 'synced') {
      void roomStorage.pushCloudRoom(freshDemo);
    }
    showToast('Reset "Sunday Family Game" demo sandbox to Day 4, Turn 38.', 'info');
  }, [upsertLocalRoom, syncStatus, showToast]);

  const exportActiveRoom = useCallback(() => {
    if (!activeRoom) return null;
    return roomStorage.exportRoomJson(activeRoom);
  }, [activeRoom]);

  const importRoomFromJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const imported = roomStorage.importRoomJson(rawJson);
        upsertLocalRoom(imported);
        setActiveRoomId(imported.id);
        showToast(`Imported room "${imported.name}" (${imported.code})`, 'success');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not import room JSON.', 'error');
        return false;
      }
    },
    [upsertLocalRoom, showToast]
  );

  return {
    authReady,
    currentUser,
    profilesSummary,
    vapidPublicKey,
    invitedRoomCode,
    demoGuestMode,
    rooms,
    activeRoom,
    viewingPlayerId: effectiveViewingPlayerId,
    setViewingPlayerId,
    claimedPlayerId,
    isSeatLocked,
    claimSeat,
    enablePassAndPlay,
    syncStatus,
    syncDriver,
    toast,
    showToast,
    login,
    register,
    updateProfile,
    logout,
    enablePushAlerts,
    disablePushAlerts,
    openDemoSandbox,
    createLobbyRoom,
    createSoloAiRoom,
    joinActiveRoom,
    leaveActiveRoom,
    startActiveRoom,
    dispatchGameAction,
    sendChatMessage,
    sendAiChatMessage,
    nudgeActivePlayer,
    toggleReaction,
    joinRoomByCode,
    openRoom,
    leaveToLobby,
    resetDemoRoom,
    exportActiveRoom,
    importRoomFromJson,
  };
}
