import crypto from 'node:crypto';
import { createInitialMonopolyState, DEFAULT_MONOPOLY_RULES } from '../src/games/monopoly/monopolyEngine.js';
import type { MonopolyHouseRules } from '../src/games/monopoly/types.js';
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

export async function GET(): Promise<Response> {
  try {
    const rooms = await listRooms();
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
      action?: 'create_lobby';
      name?: string;
      rules?: MonopolyHouseRules;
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

      // Generate a unique 4-char code
      let code = generateRoomCode();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const exists = await readRoom(code);
        if (!exists) break;
        code = generateRoomCode();
      }

      const rules: MonopolyHouseRules = {
        ...DEFAULT_MONOPOLY_RULES,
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
