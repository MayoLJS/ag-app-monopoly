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

export async function PUT(request: Request): Promise<Response> {
  try {
    const code = extractCode(request);
    if (!code) return json({ error: 'Room code is required' }, 400);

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
          error: 'Room was updated by another player.',
        },
        409
      );
    }

    return json({ room: result.room, merged: result.merged, driver: getActiveDriver() });
  } catch (error) {
    console.error('[PUT /api/rooms/[code]]', error);
    return json({ error: 'Failed to save room' }, 500);
  }
}
