import type { GameRoom } from '../types/core';
import type { MonopolyGameState, MonopolyHouseRules } from '../games/monopoly/types';

export type MonopolyRoom = GameRoom<MonopolyGameState, MonopolyHouseRules>;

export interface CloudRoomsResponse {
  driver: string;
  rooms: MonopolyRoom[];
}

export interface CloudRoomFetchResult {
  room?: MonopolyRoom;
  unchanged?: boolean;
  driver?: string;
}

export interface CloudPushResult {
  room: MonopolyRoom;
  driver?: string;
  conflict?: boolean;
  merged?: boolean;
}

/**
 * Clean persistence interface backed by localStorage for instant optimistic
 * updates plus /api/rooms serverless sync (Vercel Private Blob / Upstash Redis)
 * so the whole family plays live across phones.
 */
export interface RoomStorageService {
  readonly driverName: string;
  listRooms(): MonopolyRoom[];
  getRoomByCode(code: string): MonopolyRoom | null;
  saveRoom(room: MonopolyRoom): void;
  deleteRoom(roomId: string): void;
  exportRoomJson(room: MonopolyRoom): string;
  importRoomJson(json: string): MonopolyRoom;
  fetchCloudRooms(): Promise<CloudRoomsResponse | null>;
  fetchCloudRoom(code: string, since?: string): Promise<CloudRoomFetchResult | null>;
  pushCloudRoom(
    room: MonopolyRoom,
    options?: { expectedVersion?: number; kind?: 'game' | 'social' }
  ): Promise<CloudPushResult | null>;
}

const STORAGE_KEY = 'family-tycoon:rooms:v1';

async function safeJsonFetch<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

class HybridRoomStorageService implements RoomStorageService {
  readonly driverName = 'Vercel Cloud Sync + Local Cache';

  listRooms(): MonopolyRoom[] {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as MonopolyRoom[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  getRoomByCode(code: string): MonopolyRoom | null {
    const normalized = code.trim().toUpperCase();
    return this.listRooms().find((r) => r.code.toUpperCase() === normalized) ?? null;
  }

  saveRoom(room: MonopolyRoom): void {
    const rooms = this.listRooms();
    const idx = rooms.findIndex((r) => r.id === room.id || r.code === room.code);
    const updated: MonopolyRoom = { ...room };
    if (idx >= 0) {
      rooms[idx] = updated;
    } else {
      rooms.unshift(updated);
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    } catch {
      // Ignore quota issues in restricted browsers
    }
  }

  deleteRoom(roomId: string): void {
    const rooms = this.listRooms().filter((r) => r.id !== roomId);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    } catch {
      // Ignore
    }
  }

  exportRoomJson(room: MonopolyRoom): string {
    return JSON.stringify(room, null, 2);
  }

  importRoomJson(json: string): MonopolyRoom {
    const parsed = JSON.parse(json) as MonopolyRoom;
    if (!parsed || !parsed.code || !parsed.state || !Array.isArray(parsed.state.players)) {
      throw new Error('Invalid Family Tycoon room backup JSON.');
    }
    return parsed;
  }

  async fetchCloudRooms(): Promise<CloudRoomsResponse | null> {
    return safeJsonFetch<CloudRoomsResponse>('/api/rooms');
  }

  async fetchCloudRoom(code: string, since?: string): Promise<CloudRoomFetchResult | null> {
    const cleanCode = encodeURIComponent(code.trim().toUpperCase());
    const qs = since ? `?since=${encodeURIComponent(since)}` : '';
    return safeJsonFetch<CloudRoomFetchResult>(`/api/rooms/${cleanCode}${qs}`);
  }

  async pushCloudRoom(
    room: MonopolyRoom,
    options?: { expectedVersion?: number; kind?: 'game' | 'social' }
  ): Promise<CloudPushResult | null> {
    const cleanCode = encodeURIComponent(room.code.trim().toUpperCase());
    try {
      const res = await fetch(`/api/rooms/${cleanCode}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room,
          expectedVersion: options?.expectedVersion,
          kind: options?.kind ?? 'game',
        }),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) return null;

      if (res.status === 409) {
        const body = (await res.json()) as CloudPushResult;
        return body?.room ? { ...body, conflict: true } : null;
      }

      if (!res.ok) return null;
      return (await res.json()) as CloudPushResult;
    } catch {
      return null;
    }
  }
}

export const roomStorage: RoomStorageService = new HybridRoomStorageService();
