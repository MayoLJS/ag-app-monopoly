import { getActiveDriver, listRooms, writeRoom, type StoredRoom } from './_lib/store.js';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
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
    const body = (await request.json()) as { room?: StoredRoom };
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
