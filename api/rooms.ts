import crypto from 'node:crypto';
import { AI_DIFFICULTY_META, buildAiOpponents } from '../src/games/monopoly/aiEngine.js';
import {
  createInitialMonopolyState,
  FAMILY_DEFAULT_RULES,
} from '../src/games/monopoly/monopolyEngine.js';
import type { MonopolyHouseRules } from '../src/games/monopoly/types.js';
import type { AiDifficulty } from '../src/types/core.js';
import { extractSessionProfileId, getProfileById } from './_lib/profiles.js';
import { getActiveDriver, listRooms, readRoom, writeRoom, type StoredRoom } from './_lib/store.js';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

async function generateUniqueRoomCode(): Promise<string> {
  let code = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const exists = await readRoom(code);
    if (!exists) break;
    code = generateRoomCode();
  }
  return code;
}

export async function GET(request: Request): Promise<Response> {
  try {
    const sessionProfileId = extractSessionProfileId(request);
    const allRooms = await listRooms();
    // Keep Solo vs AI rooms private to the player who started them
    const rooms = allRooms.filter((r) => !r.isSoloAi || (sessionProfileId && r.hostId === sessionProfileId));
    return json({
      driver: getActiveDriver(),
      rooms,
    });
  } catch (error) {
    console.error('[GET /api/rooms]', error);
    return json({ error: 'Failed to load family rooms' }, 500);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as {
      action?: 'create_lobby' | 'create_solo_ai';
      name?: string;
      rules?: MonopolyHouseRules;
      aiDifficulty?: AiDifficulty;
      aiCount?: number;
      room?: StoredRoom;
    };

    // Authenticated Waiting Room creation (anyone logged in can start a game & share code!)
    if (body?.action === 'create_lobby') {
      const profileId = extractSessionProfileId(request);
      if (!profileId) {
        return json({ error: 'Please sign in with your family profile first.' }, 401);
      }
      const host = await getProfileById(profileId);
      if (!host) {
        return json({ error: 'Profile not found. Please sign in again.' }, 401);
      }

      const code = await generateUniqueRoomCode();
      const rules: MonopolyHouseRules = {
        ...FAMILY_DEFAULT_RULES,
        ...(body.rules ?? {}),
      };
      const hostPlayer = {
        id: host.id,
        name: host.name,
        initials: host.initials,
        token: host.token,
        color: host.color,
      };
      const { state } = createInitialMonopolyState([hostPlayer], rules);
      const now = new Date().toISOString();
      const roomName = (body.name ?? '').trim() || `${host.name}'s London Game`;

      const newRoom: StoredRoom = {
        id: `room-${crypto.randomBytes(5).toString('hex')}`,
        code,
        name: roomName,
        gameId: 'monopoly',
        status: 'waiting',
        hostId: host.id,
        isDemo: false,
        isSoloAi: false,
        lobbyPlayers: [hostPlayer],
        playerWhatsapp: host.whatsappNumber ? { [host.id]: host.whatsappNumber } : {},
        createdAt: now,
        updatedAt: now,
        rules,
        state,
        activityLog: [
          {
            id: `evt-open-${Date.now()}`,
            timestamp: now,
            type: 'system',
            actorId: host.id,
            message: `${host.name} opened "${roomName}" — waiting for family members to join with code ${code}!`,
          },
        ],
        chatMessages: [],
      };

      const result = await writeRoom(newRoom);
      return json({ driver: getActiveDriver(), room: result.room }, 201);
    }

    // Authenticated Solo vs AI Room (instant play in a private room against Casual/Serious/Tycoon AI!)
    if (body?.action === 'create_solo_ai') {
      const profileId = extractSessionProfileId(request);
      if (!profileId) {
        return json({ error: 'Please sign in with your family profile first.' }, 401);
      }
      const host = await getProfileById(profileId);
      if (!host) {
        return json({ error: 'Profile not found. Please sign in again.' }, 401);
      }

      const difficulty: AiDifficulty =
        body.aiDifficulty === 'casual' ||
        body.aiDifficulty === 'serious' ||
        body.aiDifficulty === 'tycoon'
          ? body.aiDifficulty
          : 'serious';
      const aiCount = Math.max(1, Math.min(3, Number(body.aiCount) || 3));

      const code = await generateUniqueRoomCode();
      const rules: MonopolyHouseRules = {
        ...FAMILY_DEFAULT_RULES,
        turnTimerHours: 0,
        ...(body.rules ?? {}),
      };

      const hostPlayer = {
        id: host.id,
        name: host.name,
        initials: host.initials,
        token: host.token,
        color: host.color,
        isAi: false,
      };
      const aiPlayers = buildAiOpponents(hostPlayer, aiCount, difficulty);
      const allPlayers = [hostPlayer, ...aiPlayers];
      const { state, initialEvents } = createInitialMonopolyState(allPlayers, rules);
      const now = new Date().toISOString();
      const diffMeta = AI_DIFFICULTY_META[difficulty];
      const roomName =
        (body.name ?? '').trim() || `${host.name} vs ${diffMeta.label} AI`;

      const leadAi = aiPlayers[0];
      const greeting =
        difficulty === 'tycoon'
          ? `Welcome to London, ${host.name}! Don't expect any cheap deals at my table. 👑`
          : difficulty === 'serious'
          ? `Ready for a proper match, ${host.name}? Let's see who owns Mayfair first! 🎯`
          : `Hey ${host.name}! Relaxed London game — good luck and have fun rolling! 🌱`;

      const newRoom: StoredRoom = {
        id: `room-ai-${crypto.randomBytes(5).toString('hex')}`,
        code,
        name: roomName,
        gameId: 'monopoly',
        status: 'active',
        hostId: host.id,
        isDemo: false,
        isSoloAi: true,
        aiDifficulty: difficulty,
        lobbyPlayers: allPlayers,
        playerWhatsapp: {},
        createdAt: now,
        updatedAt: now,
        rules,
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

      const result = await writeRoom(newRoom);
      return json({ driver: getActiveDriver(), room: result.room }, 201);
    }

    // Fallback: direct room seed (e.g., demo room LNDN)
    const room = body?.room;
    if (!room || typeof room.code !== 'string' || !room.state) {
      return json({ error: 'Missing valid room payload' }, 400);
    }

    const result = await writeRoom(room);
    return json({ driver: getActiveDriver(), room: result.room }, 201);
  } catch (error) {
    console.error('[POST /api/rooms]', error);
    return json({ error: 'Failed to save room' }, 500);
  }
}
