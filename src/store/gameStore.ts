import { useCallback, useEffect, useRef, useState } from 'react';
import { getGameAdapter } from '../engine/gameRegistry';
import { createDemoFamilyRoom } from '../games/monopoly/demoGame';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../games/monopoly/types';
import { roomStorage, type MonopolyRoom } from '../services/roomStorage';
import type { ActivityEvent, ChatMessage, PlayerSetup } from '../types/core';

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

  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => {
    const urlCode = getInitialRoomCodeFromUrl();
    const existing = roomStorage.listRooms();
    if (urlCode) {
      const match = existing.find((r) => r.code.toUpperCase() === urlCode);
      if (match) return match.id;
    }
    return existing[0]?.id ?? 'room-demo-sunday';
  });

  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? null;

  const [claimedSeatsByCode, setClaimedSeatsByCode] = useState<Record<string, string | null>>({});

  const [viewingPlayerId, setViewingPlayerId] = useState<string>(() => {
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

  const showToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      const id = `t-${Date.now()}`;
      setToast({ id, message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Resolve claimed seat for the active room (null = Pass-and-Play unlocked)
  const rawClaimedSeat = activeRoom
    ? activeRoom.code in claimedSeatsByCode
      ? claimedSeatsByCode[activeRoom.code]
      : readClaimedSeat(activeRoom.code)
    : null;
  const claimedPlayerId =
    activeRoom && rawClaimedSeat && activeRoom.state.players.some((p) => p.id === rawClaimedSeat)
      ? rawClaimedSeat
      : null;
  const isSeatLocked = claimedPlayerId !== null;

  // Derive valid viewingPlayerId during render (locked seat takes precedence!)
  const effectiveViewingPlayerId = claimedPlayerId
    ? claimedPlayerId
    : activeRoom && activeRoom.state.players.some((p) => p.id === viewingPlayerId)
    ? viewingPlayerId
    : activeRoom?.state.turn.activePlayerId ?? viewingPlayerId;

  const claimSeat = useCallback(
    (playerId: string) => {
      if (!activeRoom) return;
      const target = activeRoom.state.players.find((p) => p.id === playerId);
      if (!target) return;
      writeClaimedSeat(activeRoom.code, playerId);
      setClaimedSeatsByCode((prev) => ({ ...prev, [activeRoom.code]: playerId }));
      setViewingPlayerId(playerId);
      showToast(`Locked this device to ${target.token} ${target.name}`, 'success');
    },
    [activeRoom, showToast, setClaimedSeatsByCode, setViewingPlayerId]
  );

  const enablePassAndPlay = useCallback(() => {
    if (!activeRoom) return;
    writeClaimedSeat(activeRoom.code, null);
    setClaimedSeatsByCode((prev) => ({ ...prev, [activeRoom.code]: null }));
    showToast('Pass-and-Play unlocked — anyone can switch seats on this device.', 'info');
  }, [activeRoom, showToast, setClaimedSeatsByCode]);

  const upsertLocalRoom = useCallback((room: MonopolyRoom) => {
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

  const persistRoom = useCallback(
    (updatedRoom: MonopolyRoom, syncKind: 'game' | 'social' = 'game') => {
      const expectedVersion = updatedRoom.version;
      const stamped: MonopolyRoom = {
        ...updatedRoom,
        version: (updatedRoom.version ?? 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      upsertLocalRoom(stamped);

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
    },
    [upsertLocalRoom, showToast, setSyncDriver, setSyncStatus]
  );

  // Initial cloud bootstrap + URL ?room=CODE deep-link hydration
  useEffect(() => {
    let cancelled = false;

    async function bootstrapCloud() {
      const urlCode = getInitialRoomCodeFromUrl();

      if (urlCode) {
        const fetched = await roomStorage.fetchCloudRoom(urlCode);
        if (cancelled) return;
        if (fetched?.room) {
          setSyncStatus('synced');
          if (fetched.driver) setSyncDriver(fetched.driver);
          upsertLocalRoom(fetched.room);
          setActiveRoomId(fetched.room.id);
          setViewingPlayerId(fetched.room.state.turn.activePlayerId);
        }
      }

      const cloudList = await roomStorage.fetchCloudRooms();
      if (cancelled) return;

      if (!cloudList) {
        setSyncStatus('local');
        return;
      }

      setSyncStatus('synced');
      setSyncDriver(cloudList.driver);

      if (cloudList.rooms.length === 0) {
        // Seed demo Sunday Family Game into the cloud store once so any phone can join LNDN immediately
        const demo = createDemoFamilyRoom();
        const seeded = await roomStorage.pushCloudRoom(demo);
        if (!cancelled && seeded?.room) {
          upsertLocalRoom(seeded.room);
        }
        return;
      }

      for (const remoteRoom of cloudList.rooms) {
        upsertLocalRoom(remoteRoom);
      }
    }

    void bootstrapCloud();
    return () => {
      cancelled = true;
    };
  }, [upsertLocalRoom]);

  // Keep browser URL synced with active room code for easy sharing
  useEffect(() => {
    syncUrlRoomCode(activeRoom?.code ?? null);
  }, [activeRoom?.code]);

  // Live multi-device polling every 3.5 seconds while tab is visible
  useEffect(() => {
    if (!activeRoom || syncStatus === 'local') return;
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

  const dispatchGameAction = useCallback(
    (action: MonopolyAction): { ok: boolean; error?: string; events?: ActivityEvent[] } => {
      if (!activeRoom) return { ok: false, error: 'No active game room.' };
      const adapter = getGameAdapter<MonopolyGameState, MonopolyAction, MonopolyHouseRules>(
        activeRoom.gameId
      );
      const result = adapter.reduce(activeRoom.state, action, activeRoom.rules);
      if (result.error) {
        showToast(result.error, 'error');
        return { ok: false, error: result.error };
      }

      const updatedRoom: MonopolyRoom = {
        ...activeRoom,
        updatedAt: new Date().toISOString(),
        state: result.state,
        activityLog: [...[...result.events].reverse(), ...activeRoom.activityLog].slice(0, 120),
      };
      persistRoom(updatedRoom);
      return { ok: true, events: result.events };
    },
    [activeRoom, persistRoom, showToast]
  );

  const sendChatMessage = useCallback(
    (text: string, isNudge = false) => {
      if (!activeRoom) return;
      const trimmed = text.trim();
      if (!trimmed) return;
      const sender =
        activeRoom.state.players.find((p) => p.id === effectiveViewingPlayerId) ??
        activeRoom.state.players[0];
      if (!sender) return;

      const msg: ChatMessage = {
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: sender.id,
        senderName: sender.name,
        senderColor: sender.color,
        text: trimmed,
        timestamp: new Date().toISOString(),
        isNudge,
      };

      const extraEvents = isNudge
        ? [
            {
              id: `evt-nudge-${Date.now()}`,
              timestamp: new Date().toISOString(),
              type: 'nudge' as const,
              actorId: sender.id,
              message: `${sender.name} sent a friendly nudge in family chat!`,
            },
          ]
        : [];

      persistRoom(
        {
          ...activeRoom,
          updatedAt: new Date().toISOString(),
          chatMessages: [...activeRoom.chatMessages, msg].slice(-80),
          activityLog: [...extraEvents, ...activeRoom.activityLog].slice(0, 120),
        },
        'social'
      );
    },
    [activeRoom, effectiveViewingPlayerId, persistRoom]
  );

  const createRoom = useCallback(
    (name: string, players: PlayerSetup[], rules: MonopolyHouseRules) => {
      const adapter = getGameAdapter<MonopolyGameState, MonopolyAction, MonopolyHouseRules>(
        'monopoly'
      );
      const { state, initialEvents } = adapter.createInitialState(players, rules);
      const now = new Date().toISOString();
      const newRoom: MonopolyRoom = {
        id: `room-${Date.now().toString(36)}`,
        code: generateRoomCode(),
        name: name.trim() || 'Family Monopoly Night',
        gameId: 'monopoly',
        createdAt: now,
        updatedAt: now,
        rules,
        state,
        activityLog: initialEvents,
        chatMessages: [
          {
            id: `chat-init-${Date.now()}`,
            senderId: players[0].id,
            senderName: players[0].name,
            senderColor: players[0].color,
            text: `Welcome to ${name.trim() || 'Family Tycoon'}! Take your turns whenever you have a spare minute.`,
            timestamp: now,
          },
        ],
      };
      persistRoom(newRoom);
      setActiveRoomId(newRoom.id);
      setViewingPlayerId(players[0].id);
      showToast(`Created "${newRoom.name}" (Code: ${newRoom.code})`, 'success');
      return newRoom;
    },
    [persistRoom, showToast, setViewingPlayerId]
  );

  const joinRoomByCode = useCallback(
    async (code: string): Promise<boolean> => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return false;

      // Check cloud first so family members can join rooms created on other devices
      const remote = await roomStorage.fetchCloudRoom(normalized);
      if (remote?.room) {
        setSyncStatus('synced');
        if (remote.driver) setSyncDriver(remote.driver);
        upsertLocalRoom(remote.room);
        setActiveRoomId(remote.room.id);
        setViewingPlayerId(remote.room.state.turn.activePlayerId);
        showToast(`Joined "${remote.room.name}"`, 'success');
        return true;
      }

      const found = rooms.find((r) => r.code.toUpperCase() === normalized);
      if (!found) {
        showToast(
          `No room found with code "${normalized}". Try "LNDN" for the demo room.`,
          'warning'
        );
        return false;
      }
      setActiveRoomId(found.id);
      setViewingPlayerId(found.state.turn.activePlayerId);
      showToast(`Joined "${found.name}"`, 'success');
      return true;
    },
    [rooms, showToast, upsertLocalRoom, setViewingPlayerId, setSyncStatus, setSyncDriver]
  );

  const openRoom = useCallback(
    (roomId: string) => {
      const found = rooms.find((r) => r.id === roomId);
      if (!found) return;
      setActiveRoomId(found.id);
      setViewingPlayerId(found.state.turn.activePlayerId);
    },
    [rooms, setViewingPlayerId]
  );

  const leaveToLobby = useCallback(() => {
    setActiveRoomId(null);
  }, []);

  const resetDemoRoom = useCallback(() => {
    const freshDemo = createDemoFamilyRoom();
    persistRoom(freshDemo);
    setActiveRoomId(freshDemo.id);
    setViewingPlayerId(freshDemo.state.turn.activePlayerId);
    showToast('Reset "Sunday Family Game" demo room to Day 4, Turn 38.', 'info');
  }, [persistRoom, showToast, setViewingPlayerId]);

  const exportActiveRoom = useCallback(() => {
    if (!activeRoom) return null;
    return roomStorage.exportRoomJson(activeRoom);
  }, [activeRoom]);

  const importRoomFromJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const imported = roomStorage.importRoomJson(rawJson);
        persistRoom(imported);
        setActiveRoomId(imported.id);
        setViewingPlayerId(imported.state.turn.activePlayerId);
        showToast(`Imported room "${imported.name}" (${imported.code})`, 'success');
        return true;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not import room JSON.',
          'error'
        );
        return false;
      }
    },
    [persistRoom, showToast, setViewingPlayerId]
  );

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

      if (targetKind === 'event') {
        persistRoom(
          {
            ...activeRoom,
            activityLog: activeRoom.activityLog.map((e) =>
              e.id === itemId ? { ...e, reactions: updateMap(e.reactions) } : e
            ),
          },
          'social'
        );
      } else {
        persistRoom(
          {
            ...activeRoom,
            chatMessages: activeRoom.chatMessages.map((m) =>
              m.id === itemId ? { ...m, reactions: updateMap(m.reactions) } : m
            ),
          },
          'social'
        );
      }
    },
    [activeRoom, effectiveViewingPlayerId, persistRoom]
  );

  return {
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
    dispatchGameAction,
    sendChatMessage,
    toggleReaction,
    createRoom,
    joinRoomByCode,
    openRoom,
    leaveToLobby,
    resetDemoRoom,
    exportActiveRoom,
    importRoomFromJson,
  };
}
