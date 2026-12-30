import { get as blobGet, list as blobList, put as blobPut } from '@vercel/blob';
import { metric } from '@vercel/functions';
import { Redis } from '@upstash/redis';

export interface StoredRoom {
  id: string;
  code: string;
  name: string;
  gameId: string;
  status?: 'waiting' | 'active' | 'finished';
  hostId?: string;
  isDemo?: boolean;
  lobbyPlayers?: Array<{
    id: string;
    name: string;
    initials: string;
    token: string;
    color: string;
  }>;
  playerWhatsapp?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  rules: unknown;
  state: unknown;
  activityLog: unknown[];
  chatMessages: unknown[];
}

export type StorageDriver = 'upstash-redis' | 'vercel-blob' | 'memory';

const memoryStore = new Map<string, StoredRoom>();

function normalizeCode(code: string): string {
  return code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function getActiveDriver(): StorageDriver {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    return 'upstash-redis';
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return 'vercel-blob';
  }
  return 'memory';
}

let _redis: Redis | null = null;
function getRedis(): Redis {
  if (!_redis) {
    _redis = Redis.fromEnv();
  }
  return _redis;
}

const ROOM_PREFIX = 'family-tycoon:room:';
const ROOM_INDEX_KEY = 'family-tycoon:room-codes';
const BLOB_PREFIX = 'rooms/';

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

export async function readRoom(rawCode: string): Promise<StoredRoom | null> {
  const code = normalizeCode(rawCode);
  if (!code) return null;

  const driver = getActiveDriver();
  const startedAt = performance.now();

  try {
    let room: StoredRoom | null = null;

    if (driver === 'upstash-redis') {
      const data = await getRedis().get<StoredRoom>(`${ROOM_PREFIX}${code}`);
      room = data ?? null;
    } else if (driver === 'vercel-blob') {
      const pathname = `${BLOB_PREFIX}${code}.json`;
      const result = await blobGet(pathname, { access: 'private', useCache: false });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await streamToText(result.stream);
        room = JSON.parse(text) as StoredRoom;
      }
    } else {
      room = memoryStore.get(code) ?? null;
    }

    metric('rooms.read', 1, { provider: driver, outcome: room ? 'hit' : 'miss' });
    return room;
  } catch (error) {
    metric('rooms.read', 1, { provider: driver, outcome: 'error' });
    throw error;
  } finally {
    metric('rooms.read_duration_ms', performance.now() - startedAt, { provider: driver });
  }
}

export async function writeRoom(room: StoredRoom): Promise<StoredRoom> {
  const code = normalizeCode(room.code);
  if (!code) throw new Error('Invalid room code');

  const driver = getActiveDriver();
  const startedAt = performance.now();
  const stamped: StoredRoom = {
    ...room,
    code,
    updatedAt: new Date().toISOString(),
  };

  try {
    if (driver === 'upstash-redis') {
      const redis = getRedis();
      await redis.set(`${ROOM_PREFIX}${code}`, stamped);
      await redis.sadd(ROOM_INDEX_KEY, code);
    } else if (driver === 'vercel-blob') {
      const pathname = `${BLOB_PREFIX}${code}.json`;
      await blobPut(pathname, JSON.stringify(stamped), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
      });
    } else {
      memoryStore.set(code, stamped);
    }

    metric('rooms.write', 1, { provider: driver, outcome: 'success' });
    return stamped;
  } catch (error) {
    metric('rooms.write', 1, { provider: driver, outcome: 'error' });
    throw error;
  } finally {
    metric('rooms.write_duration_ms', performance.now() - startedAt, { provider: driver });
  }
}

export async function listRooms(): Promise<StoredRoom[]> {
  const driver = getActiveDriver();
  const startedAt = performance.now();

  try {
    let rooms: StoredRoom[] = [];

    if (driver === 'upstash-redis') {
      const redis = getRedis();
      const codes = await redis.smembers<string[]>(ROOM_INDEX_KEY);
      if (codes.length > 0) {
        const keys = codes.map((c) => `${ROOM_PREFIX}${c}`);
        const values = await redis.mget<Array<StoredRoom | null>>(...keys);
        rooms = values.filter((r): r is StoredRoom => r !== null);
      }
    } else if (driver === 'vercel-blob') {
      const { blobs } = await blobList({ prefix: BLOB_PREFIX, limit: 30 });
      const fetched = await Promise.all(
        blobs
          .filter((b) => b.pathname.endsWith('.json'))
          .map(async (b) => {
            const res = await blobGet(b.pathname, { access: 'private', useCache: false });
            if (!res || res.statusCode !== 200 || !res.stream) return null;
            try {
              return JSON.parse(await streamToText(res.stream)) as StoredRoom;
            } catch {
              return null;
            }
          })
      );
      rooms = fetched.filter((r): r is StoredRoom => r !== null);
    } else {
      rooms = Array.from(memoryStore.values());
    }

    rooms.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    metric('rooms.list', 1, { provider: driver, outcome: 'success' });
    return rooms;
  } catch (error) {
    metric('rooms.list', 1, { provider: driver, outcome: 'error' });
    throw error;
  } finally {
    metric('rooms.list_duration_ms', performance.now() - startedAt, { provider: driver });
  }
}
