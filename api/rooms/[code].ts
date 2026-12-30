import { waitUntil } from '@vercel/functions';
import { PLAYER_TOKENS } from '../../src/games/monopoly/boardData.js';
import {
  createInitialMonopolyState,
  reduceMonopolyState,
} from '../../src/games/monopoly/monopolyEngine.js';
import type {
  MonopolyAction,
  MonopolyGameState,
  MonopolyHouseRules,
} from '../../src/games/monopoly/types.js';
import type { ActivityEvent, ChatMessage } from '../../src/types/core.js';
import { extractSessionProfileId, getProfileById } from '../_lib/profiles.js';
import { sendPushToProfile } from '../_lib/push.js';
import { getActiveDriver, readRoom, writeRoom, type StoredRoom } from '../_lib/store.js';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function extractCode(request: Request): string {
  const url = new URL(request.url);
  const segments = url.pathname.split('/').filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1] ?? '').toUpperCase();
}

function getActionActorId(action: MonopolyAction): string | null {
  switch (action.type) {
    case 'DISMISS_CARD':
      return null;
    case 'PROPOSE_TRADE':
      return action.fromPlayerId;
    case 'FINALIZE_AUCTION':
      return action.actorId;
    default:
      return action.playerId;
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const code = extractCode(request);
    if (!code) return json({ error: 'Room code is required' }, 400);

    const room = await readRoom(code);
    if (!room) {
      return json({ error: 'Room not found', driver: getActiveDriver() }, 404);
    }

    const since = new URL(request.url).searchParams.get('since');
    if (since && room.updatedAt === since) {
      return json({ unchanged: true, updatedAt: room.updatedAt, driver: getActiveDriver() });
    }

    return json({ room, driver: getActiveDriver() });
  } catch (error) {
    console.error('[GET /api/rooms/[code]]', error);
    return json({ error: 'Failed to load room' }, 500);
  }
}

/**
 * Authoritative, session-verified room mutations:
 * - join / leave / start (Waiting Room lifecycle)
 * - game_action (strict server-enforced turn lock + automatic Web Push notifications)
 * - chat / react / nudge
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const code = extractCode(request);
    if (!code) return json({ error: 'Room code is required' }, 400);

    const room = await readRoom(code);
    if (!room) return json({ error: 'Room not found.' }, 404);

    const body = (await request.json()) as {
      action?: 'join' | 'leave' | 'start' | 'game_action' | 'chat' | 'react' | 'nudge';
      gameAction?: MonopolyAction;
      text?: string;
      targetKind?: 'event' | 'chat';
      itemId?: string;
      emoji?: string;
      demoActorId?: string;
      aiSenderId?: string;
    };

    const sessionProfileId = extractSessionProfileId(request);
    const isDemo = Boolean(room.isDemo);

    if (!isDemo && !sessionProfileId) {
      return json({ error: 'Please sign in with your family profile first.' }, 401);
    }

    const profile = sessionProfileId ? await getProfileById(sessionProfileId) : null;
    if (!isDemo && !profile) {
      return json({ error: 'Session expired. Please sign in again.' }, 401);
    }

    const now = new Date().toISOString();
    const state = room.state as MonopolyGameState;
    const rules = room.rules as MonopolyHouseRules;
    const activityLog = (room.activityLog ?? []) as ActivityEvent[];
    const chatMessages = (room.chatMessages ?? []) as ChatMessage[];

    // 1. JOIN WAITING ROOM
    if (body.action === 'join') {
      if (!profile) return json({ error: 'Sign in to join this room.' }, 401);
      const currentPlayers = room.lobbyPlayers ?? [];

      if (room.status === 'waiting' && currentPlayers.some((p) => p.id === profile.id)) {
        return json({ room, driver: getActiveDriver() });
      }
      if (room.status !== 'waiting' && state.players.some((p) => p.id === profile.id)) {
        return json({ room, driver: getActiveDriver() });
      }
      if (room.status !== 'waiting') {
        return json(
          { error: 'This game has already started. You can spectate or start a new room!' },
          409
        );
      }
      if (currentPlayers.length >= 6) {
        return json({ error: 'This room already has the maximum of 6 players.' }, 409);
      }

      const takenTokens = new Set(currentPlayers.map((p) => p.token));
      const token = takenTokens.has(profile.token)
        ? PLAYER_TOKENS.find((t) => !takenTokens.has(t.emoji))?.emoji ?? profile.token
        : profile.token;

      const joinedPlayer = {
        id: profile.id,
        name: profile.name,
        initials: profile.initials,
        token,
        color: profile.color,
      };

      const updatedRoom: StoredRoom = {
        ...room,
        lobbyPlayers: [...currentPlayers, joinedPlayer],
        playerWhatsapp: {
          ...(room.playerWhatsapp ?? {}),
          ...(profile.whatsappNumber ? { [profile.id]: profile.whatsappNumber } : {}),
        },
        activityLog: [
          {
            id: `evt-join-${Date.now()}`,
            timestamp: now,
            type: 'system',
            actorId: profile.id,
            message: `${profile.token} ${profile.name} joined the lobby!`,
          },
          ...activityLog,
        ].slice(0, 120),
      };

      const res = await writeRoom(updatedRoom);
      return json({ room: res.room, driver: getActiveDriver() });
    }

    // 2. LEAVE WAITING ROOM
    if (body.action === 'leave') {
      if (!profile) return json({ error: 'Sign in required.' }, 401);
      if (room.status !== 'waiting') {
        return json({ error: 'Cannot leave after the game has started.' }, 400);
      }
      const remaining = (room.lobbyPlayers ?? []).filter((p) => p.id !== profile.id);
      const nextHostId =
        room.hostId === profile.id ? remaining[0]?.id ?? room.hostId : room.hostId;

      const res = await writeRoom({
        ...room,
        hostId: nextHostId,
        lobbyPlayers: remaining,
      });
      return json({ room: res.room, driver: getActiveDriver() });
    }

    // 3. START GAME (Host only)
    if (body.action === 'start') {
      if (!profile) return json({ error: 'Sign in required.' }, 401);
      if (room.status !== 'waiting') {
        return json({ error: 'Game is already active.' }, 400);
      }
      if (room.hostId && room.hostId !== profile.id) {
        return json({ error: 'Only the room host can start the game.' }, 403);
      }
      const lobbyPlayers = room.lobbyPlayers ?? [];
      if (lobbyPlayers.length < 2) {
        return json({ error: 'Wait for at least 2 family members to join before starting.' }, 400);
      }

      const { state: initialState, initialEvents } = createInitialMonopolyState(
        lobbyPlayers,
        rules
      );

      const res = await writeRoom({
        ...room,
        status: 'active',
        state: initialState,
        activityLog: [...initialEvents, ...activityLog].slice(0, 120),
        chatMessages: [
          ...chatMessages,
          {
            id: `chat-start-${Date.now()}`,
            senderId: profile.id,
            senderName: profile.name,
            senderColor: profile.color,
            text: `🎲 Game on! ${lobbyPlayers[0].name} rolls first — good luck everyone!`,
            timestamp: now,
          },
        ],
      });

      for (const p of lobbyPlayers) {
        if (p.id !== profile.id) {
          waitUntil(
            sendPushToProfile(p.id, {
              title: `🎲 ${room.name} has started!`,
              body: `${lobbyPlayers[0].name} rolls first. Tap to join the table!`,
              url: `/?room=${room.code}`,
              tag: `start-${room.code}`,
            })
          );
        }
      }

      return json({ room: res.room, driver: getActiveDriver() });
    }

    // 4. AUTHORITATIVE GAME ACTION (Strict turn/profile lock!)
    if (body.action === 'game_action') {
      const gameAction = body.gameAction;
      if (!gameAction) return json({ error: 'Missing gameAction payload.' }, 400);
      if (room.status === 'waiting') {
        return json({ error: 'Game has not started yet.' }, 400);
      }

      const actorId = getActionActorId(gameAction);
      const actorPlayer = actorId ? state.players.find((p) => p.id === actorId) : null;
      const isHostAuthorizedAiMove = Boolean(
        actorPlayer?.isAi && profile && room.hostId === profile.id
      );

      if (!isDemo && actorId && actorId !== profile!.id && !isHostAuthorizedAiMove) {
        return json(
          { error: 'Turn locked: you can only act for your own family profile!' },
          403
        );
      }

      if (
        !isDemo &&
        actorId &&
        !isHostAuthorizedAiMove &&
        !state.players.some((p) => p.id === profile!.id)
      ) {
        return json({ error: 'You are spectating this room and cannot make moves.' }, 403);
      }

      const prevActiveId = state.turn.activePlayerId;
      const prevPhase = state.turn.phase;
      const result = reduceMonopolyState(state, gameAction, rules);
      if (result.error) {
        return json({ error: result.error }, 400);
      }

      const nextStatus =
        result.state.turn.phase === 'GAME_OVER' ? 'finished' : room.status ?? 'active';

      const writeRes = await writeRoom({
        ...room,
        status: nextStatus,
        state: result.state,
        activityLog: [...[...result.events].reverse(), ...activityLog].slice(0, 120),
      });

      if (!isDemo && !room.isSoloAi) {
        const nextActiveId = result.state.turn.activePlayerId;
        const nextActivePlayer = result.state.players.find((p) => p.id === nextActiveId);
        if (
          nextActiveId &&
          !nextActivePlayer?.isAi &&
          nextActiveId !== prevActiveId &&
          nextActiveId !== profile!.id
        ) {
          waitUntil(
            sendPushToProfile(nextActiveId, {
              title: `🎲 Your turn in ${room.name}!`,
              body: `${profile!.name} just finished their turn (Turn ${result.state.turn.turnNumber}). Tap to roll!`,
              url: `/?room=${room.code}`,
              tag: `turn-${room.code}`,
            })
          );
        }

        if (gameAction.type === 'PROPOSE_TRADE' && gameAction.toPlayerId !== profile!.id) {
          const targetPlayer = result.state.players.find((p) => p.id === gameAction.toPlayerId);
          if (!targetPlayer?.isAi) {
            waitUntil(
              sendPushToProfile(gameAction.toPlayerId, {
                title: `🤝 Trade offer from ${profile!.name}`,
                body: `Check your incoming deal in ${room.name}!`,
                url: `/?room=${room.code}`,
                tag: `trade-${room.code}`,
              })
            );
          }
        }

        if (
          prevPhase !== 'AUCTION_PENDING' &&
          result.state.turn.phase === 'AUCTION_PENDING' &&
          result.state.pendingAuction
        ) {
          for (const pid of result.state.pendingAuction.eligiblePlayerIds) {
            const bidder = result.state.players.find((p) => p.id === pid);
            if (pid !== profile!.id && !bidder?.isAi) {
              waitUntil(
                sendPushToProfile(pid, {
                  title: `🔨 Sealed Auction Open in ${room.name}`,
                  body: `Submit your max bid in the family chat!`,
                  url: `/?room=${room.code}`,
                  tag: `auction-${room.code}`,
                })
              );
            }
          }
        }
      }

      return json({ room: writeRes.room, driver: getActiveDriver() });
    }

    // 5. FAMILY CHAT MESSAGE
    if (body.action === 'chat') {
      const trimmed = (body.text ?? '').trim();
      if (!trimmed) return json({ error: 'Message cannot be empty.' }, 400);

      const requestedAiSender =
        body.aiSenderId && profile && room.hostId === profile.id
          ? state.players.find((p) => p.id === body.aiSenderId && p.isAi)
          : null;

      const sender = requestedAiSender
        ? requestedAiSender
        : isDemo
        ? state.players.find((p) => p.id === body.demoActorId) ?? state.players[0]
        : profile!;

      const msg: ChatMessage = {
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: sender.id,
        senderName: sender.name,
        senderColor: sender.color,
        text: trimmed.slice(0, 500),
        timestamp: now,
      };

      const res = await writeRoom(
        {
          ...room,
          chatMessages: [...chatMessages, msg].slice(-100),
        },
        { kind: 'social' }
      );
      return json({ room: res.room, driver: getActiveDriver() });
    }

    // 6. EMOJI REACTION
    if (body.action === 'react') {
      const { targetKind, itemId, emoji } = body;
      if (!targetKind || !itemId || !emoji) {
        return json({ error: 'Missing reaction fields.' }, 400);
      }
      const actorId = isDemo ? body.demoActorId ?? state.turn.activePlayerId : profile!.id;

      const updateMap = (current?: Record<string, string[]>) => {
        const next: Record<string, string[]> = { ...(current ?? {}) };
        const list = next[emoji] ?? [];
        if (list.includes(actorId)) {
          const filtered = list.filter((id) => id !== actorId);
          if (filtered.length === 0) delete next[emoji];
          else next[emoji] = filtered;
        } else {
          next[emoji] = [...list, actorId];
        }
        return next;
      };

      const res = await writeRoom(
        {
          ...room,
          activityLog:
            targetKind === 'event'
              ? activityLog.map((e) =>
                  e.id === itemId ? { ...e, reactions: updateMap(e.reactions) } : e
                )
              : activityLog,
          chatMessages:
            targetKind === 'chat'
              ? chatMessages.map((m) =>
                  m.id === itemId ? { ...m, reactions: updateMap(m.reactions) } : m
                )
              : chatMessages,
        },
        { kind: 'social' }
      );
      return json({ room: res.room, driver: getActiveDriver() });
    }

    // 7. IN-APP + PUSH NUDGE
    if (body.action === 'nudge') {
      const sender = isDemo
        ? state.players.find((p) => p.id === body.demoActorId) ?? state.players[0]
        : profile!;
      const activePlayer = state.players.find((p) => p.id === state.turn.activePlayerId);
      if (!activePlayer) return json({ error: 'No active player to nudge.' }, 400);

      const nudgeMsg: ChatMessage = {
        id: `chat-nudge-${Date.now()}`,
        senderId: sender.id,
        senderName: sender.name,
        senderColor: sender.color,
        text: `🔔 ${sender.name} nudged ${activePlayer.name}: Your turn is ready!`,
        timestamp: now,
        isNudge: true,
      };

      const nudgeEvt: ActivityEvent = {
        id: `evt-nudge-${Date.now()}`,
        timestamp: now,
        type: 'nudge',
        actorId: sender.id,
        message: `${sender.name} nudged ${activePlayer.name}!`,
      };

      const res = await writeRoom(
        {
          ...room,
          chatMessages: [...chatMessages, nudgeMsg].slice(-100),
          activityLog: [nudgeEvt, ...activityLog].slice(0, 120),
        },
        { kind: 'social' }
      );

      let pushSent = 0;
      if (!isDemo && activePlayer.id !== sender.id) {
        const pushResult = await sendPushToProfile(activePlayer.id, {
          title: `🔔 ${sender.name} nudged you!`,
          body: `It's your turn in ${room.name} (Day ${state.turn.dayNumber} • Turn ${state.turn.turnNumber}).`,
          url: `/?room=${room.code}`,
          tag: `nudge-${room.code}`,
        });
        pushSent = pushResult.sent;
      }

      return json({ room: res.room, pushSent, driver: getActiveDriver() });
    }

    return json({ error: 'Unsupported room action.' }, 400);
  } catch (error) {
    console.error('[POST /api/rooms/[code]]', error);
    return json({ error: 'Failed to process room action.' }, 500);
  }
}

export async function PUT(request: Request): Promise<Response> {
  try {
    const code = extractCode(request);
    if (!code) return json({ error: 'Room code is required' }, 400);

    const existing = await readRoom(code);
    if (existing && !existing.isDemo) {
      return json({ error: 'Use authenticated room actions for live family games.' }, 403);
    }

    const body = (await request.json()) as {
      room?: StoredRoom;
      expectedVersion?: number;
      kind?: 'game' | 'social';
    };
    const room = body?.room;
    if (!room || !room.state) {
      return json({ error: 'Missing valid room payload' }, 400);
    }

    const result = await writeRoom(
      { ...room, code },
      { expectedVersion: body.expectedVersion, kind: body.kind ?? 'game' }
    );

    if (result.conflict) {
      return json(
        {
          conflict: true,
          room: result.room,
          driver: getActiveDriver(),
          error: 'Room was updated by another player. Latest state returned.',
        },
        409
      );
    }

    return json({
      room: result.room,
      merged: result.merged,
      driver: getActiveDriver(),
    });
  } catch (error) {
    console.error('[PUT /api/rooms/[code]]', error);
    return json({ error: 'Failed to save room' }, 500);
  }
}
