import crypto from 'node:crypto';
import { get as blobGet, put as blobPut } from '@vercel/blob';
import { metric } from '@vercel/functions';
import { Redis } from '@upstash/redis';
import type { PushSubscription } from 'web-push';
import { getActiveDriver } from './store.js';

export interface StoredProfile {
  id: string;
  name: string;
  initials: string;
  token: string;
  color: string;
  whatsappNumber?: string;
  pinSalt: string;
  pinHash: string;
  pushSubscriptions: PushSubscription[];
  createdAt: string;
  updatedAt: string;
}

export interface SafeUserProfile {
  id: string;
  name: string;
  initials: string;
  token: string;
  color: string;
  whatsappNumber?: string;
  hasPush: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileSummary {
  id: string;
  name: string;
  initials: string;
  token: string;
  color: string;
  hasPush: boolean;
}

const REDIS_PROFILES_KEY = 'family-tycoon:profiles:v1';
const BLOB_PROFILES_PATH = 'profiles/registry.json';
const SESSION_COOKIE_NAME = 'ft_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 60; // 60 days

let memoryProfiles: StoredProfile[] = [];
let _redis: Redis | null = null;

function getRedis(): Redis {
  if (!_redis) _redis = Redis.fromEnv();
  return _redis;
}

function getSessionSecret(): string {
  const base =
    process.env.SESSION_SECRET ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    'family-tycoon-local-dev-secret';
  return crypto.createHash('sha256').update(base).digest('hex');
}

export function sanitizeWhatsappNumber(raw?: string): string | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 16) return undefined;
  // Convert UK leading 07... convenience format to 447...
  if (digits.startsWith('07') && digits.length === 11) {
    return `44${digits.slice(1)}`;
  }
  return digits;
}

export function makeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'PL';
}

export function hashPin(pin: string, salt?: string): { salt: string; hash: string } {
  const useSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, useSalt, 32).toString('hex');
  return { salt: useSalt, hash: derived };
}

export function verifyPin(pin: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPin(pin, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function toSafeProfile(p: StoredProfile): SafeUserProfile {
  return {
    id: p.id,
    name: p.name,
    initials: p.initials,
    token: p.token,
    color: p.color,
    whatsappNumber: p.whatsappNumber,
    hasPush: p.pushSubscriptions.length > 0,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function toProfileSummary(p: StoredProfile): ProfileSummary {
  return {
    id: p.id,
    name: p.name,
    initials: p.initials,
    token: p.token,
    color: p.color,
    hasPush: p.pushSubscriptions.length > 0,
  };
}

export function signSessionToken(profileId: string): string {
  const payload = {
    sub: profileId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

export function extractSessionProfileId(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const verified = verifySessionToken(authHeader.slice(7).trim());
    if (verified) return verified;
  }
  const cookieHeader = request.headers.get('cookie') ?? '';
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === SESSION_COOKIE_NAME) {
      const verified = verifySessionToken(decodeURIComponent(rest.join('=')));
      if (verified) return verified;
    }
  }
  return null;
}

export function buildSessionCookieHeader(token: string | null): string {
  const secure = process.env.VERCEL === '1' ? '; Secure' : '';
  if (!token) {
    return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  }
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

export async function readAllProfiles(): Promise<StoredProfile[]> {
  const driver = getActiveDriver();
  try {
    if (driver === 'upstash-redis') {
      const data = await getRedis().get<StoredProfile[]>(REDIS_PROFILES_KEY);
      return Array.isArray(data) ? data : [];
    }
    if (driver === 'vercel-blob') {
      const res = await blobGet(BLOB_PROFILES_PATH, { access: 'private', useCache: false });
      if (!res || res.statusCode !== 200 || !res.stream) return [];
      const parsed = JSON.parse(await streamToText(res.stream)) as StoredProfile[];
      return Array.isArray(parsed) ? parsed : [];
    }
    return [...memoryProfiles];
  } catch (err) {
    console.error('[profiles.readAllProfiles]', err);
    return [];
  }
}

export async function saveAllProfiles(profiles: StoredProfile[]): Promise<void> {
  const driver = getActiveDriver();
  if (driver === 'upstash-redis') {
    await getRedis().set(REDIS_PROFILES_KEY, profiles);
  } else if (driver === 'vercel-blob') {
    await blobPut(BLOB_PROFILES_PATH, JSON.stringify(profiles), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  } else {
    memoryProfiles = [...profiles];
  }
  metric('profiles.write', 1, { provider: driver, outcome: 'success' });
}

export async function getProfileById(id: string): Promise<StoredProfile | null> {
  const all = await readAllProfiles();
  return all.find((p) => p.id === id) ?? null;
}

export async function saveProfile(profile: StoredProfile): Promise<StoredProfile> {
  const all = await readAllProfiles();
  const idx = all.findIndex((p) => p.id === profile.id);
  const next = [...all];
  if (idx >= 0) next[idx] = profile;
  else next.push(profile);
  await saveAllProfiles(next);
  return profile;
}
