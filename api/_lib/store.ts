import { get as blobGet, list as blobList, put as blobPut } from '@vercel/blob';
import { metric } from '@vercel/functions';
import { Redis } from '@upstash/redis';

export interface ReactionItem {
  id: string;
  timestamp: string;
  reactions?: Record<string, string[]>;
  [key: string]: unknown;
}

export interface StoredRoom {
  id: string;
  code: string;
  name: string;
  gameId: string;
  status?: 'waiting' | 'active' | 'finished';
  hostId?: string;
  isDemo?: boolean;
  isSoloAi?: boolean;
  aiDifficulty?: 'casual' | 'serious' | 'tycoon';
  lobbyPlayers?: Array<{
    id: string;
    name: string;
    initials: string;
    token: string;
    color: string;
    isAi?: boolean;
    aiDifficulty?: 'casual' | 'serious' | 'tycoon';
  }>;
  playerWhatsapp?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  version?: number;
  rules: unknown;
  state: unknown;
  activityLog: unknown[];
  chatMessages: unknown[];
}

export type SyncKind = 'game' | 'social';

export type StorageDriver = 'upstash-redis' | 'vercel-blob' | 'memory';

export interface VersionedWriteResult {
  room: StoredRoom;
  conflict: boolean;
  merged: boolean;
}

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

function mergeReactionsMap(
  base?: Record<string, string[]>,
  incoming?: Record<string, string[]>
): Record<string, string[]> | undefined {
  if (!base && !incoming) return undefined;
  const merged: Record<string, string[]> = {};
  const keys = new Set([...Object.keys(base ?? {}), ...Object.keys(incoming ?? {})]);
  for (const emoji of keys) {
    const combined = new Set([...(base?.[emoji] ?? []), ...(incoming?.[emoji] ?? [])]);
    if (combined.size > 0) merged[emoji] = Array.from(combined);
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

function mergeTimelineList(
  baseList: unknown[],
  incomingList: unknown[],
  order: 'newest-first' | 'oldest-first',
  limit: number
): unknown[] {
  const byId = new Map<string, ReactionItem>();
  for (const raw of baseList) {
    const item = raw as ReactionItem;
    if (item && typeof item.id === 'string') {
      byId.set(item.id, item);
    }
  }
  for (const raw of incomingList) {
    const item = raw as ReactionItem;
    if (!item || typeof item.id !== 'string') continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
    } else {
      byId.set(item.id, {
        ...prev,
        ...item,
        reactions: mergeReactionsMap(prev.reactions, item.reactions),
      });
    }
  }

  const combined = Array.from(byId.values()).sort((a, b) => {
    const diff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    return order === 'newest-first' ? -diff : diff;
  });

  return order === 'newest-first' ? combined.slice(0, limit) : combined.slice(-limit);
}

/**
 * Pure conflict-resolution helper for concurrent multi-device updates.
 * - If no version mismatch exists, accepts incoming room and bumps version.
 * - If a concurrent update landed first:
 *   - For 'social' writes (chat messages / emoji reactions), safely merges chat &
 *     activity reactions onto the authoritative server state without losing data.
 *   - For 'game' writes, returns conflict=true with the latest server room so the
 *     client hydrates before retrying instead of clobbering another player's move.
 */
export function resolveVersionedRoomWrite(
  existing: StoredRoom | null,
  incoming: StoredRoom,
  expectedVersion?: number,
  kind: SyncKind = 'game'
): VersionedWriteResult {
  const now = new Date().toISOString();
  const serverVersion = existing?.version ?? 0;

  if (!existing) {
    return {
      conflict: false,
      merged: false,
      room: {
        ...incoming,
        version: Math.max(1, (incoming.version ?? 0) + 1),
        updatedAt: now,
      },
    };
  }

  const hasMismatch =
    typeof expectedVersion === 'number' && expectedVersion < serverVersion;

  if (!hasMismatch) {
    return {
      conflict: false,
      merged: false,
      room: {
        ...incoming,
        version: serverVersion + 1,
        updatedAt: now,
      },
    };
  }

  // Concurrent write detected! Safely merge social-only updates (chat/reactions)
  if (kind === 'social') {
    const mergedRoom: StoredRoom = {
      ...existing,
      version: serverVersion + 1,
      updatedAt: now,
      chatMessages: mergeTimelineList(
        existing.chatMessages ?? [],
        incoming.chatMessages ?? [],
        'oldest-first',
        80
      ),
      activityLog: mergeTimelineList(
        existing.activityLog ?? [],
        incoming.activityLog ?? [],
        'newest-first',
        120
      ),
    };
    return { conflict: false, merged: true, room: mergedRoom };
  }

  // Conflicting game-state write: reject overwrite and return latest authoritative room
  return {
    conflict: true,
    merged: false,
    room: existing,
  };
}

function normalizeStoredRoom(room: StoredRoom): StoredRoom {
  const isLegacyDemo = room.code.toUpperCase() === 'LNDN' || room.id === 'room-demo-sunday';
  if (room.isDemo === undefined || !room.status) {
    return {
      ...room,
      isDemo: room.isDemo ?? isLegacyDemo,
      status: room.status ?? 'active',
    };
  }
  return room;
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
      room = data ? normalizeStoredRoom(data) : null;
    } else if (driver === 'vercel-blob') {
      const pathname = `${BLOB_PREFIX}${code}.json`;
      const result = await blobGet(pathname, { access: 'private', useCache: false });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await streamToText(result.stream);
        room = normalizeStoredRoom(JSON.parse(text) as StoredRoom);
      }
    } else {
      const raw = memoryStore.get(code) ?? null;
      room = raw ? normalizeStoredRoom(raw) : null;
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

export async function writeRoom(
  room: StoredRoom,
  options?: { expectedVersion?: number; kind?: SyncKind }
): Promise<VersionedWriteResult> {
  const code = normalizeCode(room.code);
  if (!code) throw new Error('Invalid room code');

  const driver = getActiveDriver();
  const startedAt = performance.now();

  try {
    const existing =
      options?.expectedVersion !== undefined ? await readRoom(code) : null;
    const resolution = resolveVersionedRoomWrite(
      existing,
      { ...room, code },
      options?.expectedVersion,
      options?.kind ?? 'game'
    );

    if (resolution.conflict) {
      metric('rooms.write', 1, { provider: driver, outcome: 'conflict' });
      return resolution;
    }

    const stamped = resolution.room;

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

    metric('rooms.write', 1, {
      provider: driver,
      outcome: resolution.merged ? 'merged' : 'success',
    });
    return resolution;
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

    rooms = rooms.map(normalizeStoredRoom);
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
