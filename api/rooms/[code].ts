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

    const body = (await request.json()) as { room?: StoredRoom };
    const room = body?.room;
    if (!room || !room.state) {
      return json({ error: 'Missing valid room payload' }, 400);
    }

    const saved = await writeRoom({ ...room, code });
    return json({ room: saved, driver: getActiveDriver() });
  } catch (error) {
    console.error('[PUT /api/rooms/[code]]', error);
    return json({ error: 'Failed to save room' }, 500);
  }
}
