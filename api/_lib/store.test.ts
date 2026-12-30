import { describe, expect, it } from 'vitest';
import { resolveVersionedRoomWrite, type StoredRoom } from './store';

function makeRoom(overrides: Partial<StoredRoom> = {}): StoredRoom {
  return {
    id: 'room-1',
    code: 'LNDN',
    name: 'Sunday Family Game',
    gameId: 'monopoly',
    createdAt: '2026-12-30T10:00:00.000Z',
    updatedAt: '2026-12-30T10:00:00.000Z',
    version: 3,
    rules: {},
    state: { turnNumber: 12 },
    activityLog: [
      {
        id: 'evt-1',
        timestamp: '2026-12-30T10:00:00.000Z',
        type: 'roll',
        message: 'Sarah rolled 8',
        reactions: { '🔥': ['p-dad'] },
      },
    ],
    chatMessages: [
      {
        id: 'chat-1',
        timestamp: '2026-12-30T10:00:05.000Z',
        senderId: 'p-sarah',
        text: 'Good luck!',
      },
    ],
    ...overrides,
  };
}

describe('Conflict-safe versioned room sync', () => {
  it('accepts matching expectedVersion and increments server version', () => {
    const existing = makeRoom({ version: 3 });
    const incoming = makeRoom({ version: 4, state: { turnNumber: 13 } });

    const res = resolveVersionedRoomWrite(existing, incoming, 3, 'game');
    expect(res.conflict).toBe(false);
    expect(res.merged).toBe(false);
    expect(res.room.version).toBe(4);
    expect(res.room.state).toEqual({ turnNumber: 13 });
  });

  it('rejects stale game-state writes with conflict=true and returns authoritative server room', () => {
    const existing = makeRoom({ version: 5, state: { turnNumber: 15 } });
    const staleIncoming = makeRoom({ version: 4, state: { turnNumber: 14 } });

    const res = resolveVersionedRoomWrite(existing, staleIncoming, 3, 'game');
    expect(res.conflict).toBe(true);
    expect(res.merged).toBe(false);
    expect(res.room.version).toBe(5);
    expect(res.room.state).toEqual({ turnNumber: 15 });
  });

  it('union-merges concurrent social chat messages and emoji reactions onto newer server state', () => {
    const existing = makeRoom({
      version: 5,
      state: { turnNumber: 15 },
      chatMessages: [
        {
          id: 'chat-1',
          timestamp: '2026-12-30T10:00:05.000Z',
          senderId: 'p-sarah',
          text: 'Good luck!',
        },
        {
          id: 'chat-dad',
          timestamp: '2026-12-30T10:01:00.000Z',
          senderId: 'p-dad',
          text: 'Watch out for Mayfair!',
        },
      ],
    });

    const staleSocialIncoming = makeRoom({
      version: 4,
      state: { turnNumber: 12 },
      activityLog: [
        {
          id: 'evt-1',
          timestamp: '2026-12-30T10:00:00.000Z',
          type: 'roll',
          message: 'Sarah rolled 8',
          reactions: { '🔥': ['p-mom'], '💸': ['p-mom'] },
        },
      ],
      chatMessages: [
        {
          id: 'chat-1',
          timestamp: '2026-12-30T10:00:05.000Z',
          senderId: 'p-sarah',
          text: 'Good luck!',
        },
        {
          id: 'chat-mom',
          timestamp: '2026-12-30T10:01:05.000Z',
          senderId: 'p-mom',
          text: 'Pay up!',
        },
      ],
    });

    const res = resolveVersionedRoomWrite(existing, staleSocialIncoming, 3, 'social');
    expect(res.conflict).toBe(false);
    expect(res.merged).toBe(true);
    expect(res.room.version).toBe(6);
    // Preserves authoritative server game state (turn 15)
    expect(res.room.state).toEqual({ turnNumber: 15 });
    // Preserves BOTH Dad's and Mom's concurrent chat messages
    const chatIds = (res.room.chatMessages as Array<{ id: string }>).map((m) => m.id);
    expect(chatIds).toEqual(['chat-1', 'chat-dad', 'chat-mom']);
    // Unions emoji reactions on evt-1
    const evt1 = res.room.activityLog[0] as { reactions?: Record<string, string[]> };
    expect(evt1.reactions?.['🔥']).toEqual(expect.arrayContaining(['p-dad', 'p-mom']));
    expect(evt1.reactions?.['💸']).toEqual(['p-mom']);
  });
});
