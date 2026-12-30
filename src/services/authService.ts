import type { PublicProfileSummary, UserProfile } from '../types/core';

const SESSION_TOKEN_KEY = 'family-tycoon:session-token:v1';
const LOCAL_PROFILE_KEY = 'family-tycoon:local-profile:v1';
const LOCAL_PROFILES_LIST_KEY = 'family-tycoon:local-profiles:v1';

export interface AuthBootstrapResponse {
  profile: UserProfile | null;
  profilesSummary: PublicProfileSummary[];
  vapidPublicKey: string | null;
  cloudAvailable: boolean;
}

export interface AuthMutationResult {
  ok: boolean;
  profile?: UserProfile;
  profilesSummary?: PublicProfileSummary[];
  error?: string;
}

export function getStoredSessionToken(): string | null {
  try {
    return window.localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    else window.localStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore
  }
}

export function getAuthHeaders(): Record<string, string> {
  const token = getStoredSessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function readLocalProfiles(): Array<UserProfile & { pin: string }> {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILES_LIST_KEY);
    return raw ? (JSON.parse(raw) as Array<UserProfile & { pin: string }>) : [];
  } catch {
    return [];
  }
}

function saveLocalProfiles(list: Array<UserProfile & { pin: string }>) {
  try {
    window.localStorage.setItem(LOCAL_PROFILES_LIST_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

function readLocalCurrentProfile(): UserProfile | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

function saveLocalCurrentProfile(profile: UserProfile | null) {
  try {
    if (profile) window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
    else window.localStorage.removeItem(LOCAL_PROFILE_KEY);
  } catch {
    // Ignore
  }
}

export async function fetchAuthState(): Promise<AuthBootstrapResponse> {
  try {
    const res = await fetch('/api/auth', {
      headers: { ...getAuthHeaders() },
      credentials: 'include',
    });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as {
        profile: UserProfile | null;
        profilesSummary: PublicProfileSummary[];
        vapidPublicKey: string | null;
      };
      return {
        profile: data.profile,
        profilesSummary: data.profilesSummary ?? [],
        vapidPublicKey: data.vapidPublicKey ?? null,
        cloudAvailable: true,
      };
    }
  } catch {
    // Local offline fallback below
  }

  const localList = readLocalProfiles();
  return {
    profile: readLocalCurrentProfile(),
    profilesSummary: localList.map(({ pin: _pin, ...rest }) => rest),
    vapidPublicKey: null,
    cloudAvailable: false,
  };
}

export async function registerFamilyProfile(input: {
  name: string;
  pin: string;
  token: string;
  color: string;
  whatsappNumber?: string;
}): Promise<AuthMutationResult> {
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'register', ...input }),
    });
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      const data = (await res.json()) as {
        profile?: UserProfile;
        sessionToken?: string;
        profilesSummary?: PublicProfileSummary[];
        error?: string;
      };
      if (!res.ok) return { ok: false, error: data.error ?? 'Could not create profile.' };
      if (data.sessionToken) setStoredSessionToken(data.sessionToken);
      if (data.profile) saveLocalCurrentProfile(data.profile);
      return { ok: true, profile: data.profile, profilesSummary: data.profilesSummary };
    }
  } catch {
    // Local fallback for offline dev
  }

  const name = input.name.trim();
  const list = readLocalProfiles();
  if (list.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: `A profile named "${name}" already exists.` };
  }
  const now = new Date().toISOString();
  const words = name.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2 ? `${words[0][0]}${words[1][0]}`.toUpperCase() : name.slice(0, 2).toUpperCase();
  const created: UserProfile & { pin: string } = {
    id: `usr-local-${Date.now().toString(36)}`,
    name,
    initials,
    token: input.token,
    color: input.color,
    whatsappNumber: input.whatsappNumber?.replace(/\D/g, '') || undefined,
    hasPush: false,
    createdAt: now,
    updatedAt: now,
    pin: input.pin,
  };
  const next = [...list, created];
  saveLocalProfiles(next);
  const { pin: _pin, ...safe } = created;
  saveLocalCurrentProfile(safe);
  return {
    ok: true,
    profile: safe,
    profilesSummary: next.map(({ pin: _p, ...r }) => r),
  };
}

export async function loginFamilyProfile(input: {
  profileId?: string;
  name?: string;
  pin: string;
}): Promise<AuthMutationResult> {
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'login', ...input }),
    });
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      const data = (await res.json()) as {
        profile?: UserProfile;
        sessionToken?: string;
        profilesSummary?: PublicProfileSummary[];
        error?: string;
      };
      if (!res.ok) return { ok: false, error: data.error ?? 'Incorrect PIN.' };
      if (data.sessionToken) setStoredSessionToken(data.sessionToken);
      if (data.profile) saveLocalCurrentProfile(data.profile);
      return { ok: true, profile: data.profile, profilesSummary: data.profilesSummary };
    }
  } catch {
    // Local fallback
  }

  const list = readLocalProfiles();
  const found = input.profileId
    ? list.find((p) => p.id === input.profileId)
    : list.find((p) => p.name.toLowerCase() === (input.name ?? '').trim().toLowerCase());
  if (!found || found.pin !== input.pin.trim()) {
    return { ok: false, error: 'Incorrect PIN. Please try again.' };
  }
  const { pin: _pin, ...safe } = found;
  saveLocalCurrentProfile(safe);
  return {
    ok: true,
    profile: safe,
    profilesSummary: list.map(({ pin: _p, ...r }) => r),
  };
}

export async function updateFamilyProfile(input: {
  token?: string;
  color?: string;
  whatsappNumber?: string;
}): Promise<AuthMutationResult> {
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ action: 'update', ...input }),
    });
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      const data = (await res.json()) as {
        profile?: UserProfile;
        profilesSummary?: PublicProfileSummary[];
        error?: string;
      };
      if (!res.ok) return { ok: false, error: data.error ?? 'Update failed.' };
      if (data.profile) saveLocalCurrentProfile(data.profile);
      return { ok: true, profile: data.profile, profilesSummary: data.profilesSummary };
    }
  } catch {
    // Local fallback
  }

  const cur = readLocalCurrentProfile();
  if (!cur) return { ok: false, error: 'Not signed in.' };
  const updated: UserProfile = {
    ...cur,
    token: input.token ?? cur.token,
    color: input.color ?? cur.color,
    whatsappNumber:
      input.whatsappNumber !== undefined
        ? input.whatsappNumber.replace(/\D/g, '') || undefined
        : cur.whatsappNumber,
    updatedAt: new Date().toISOString(),
  };
  saveLocalCurrentProfile(updated);
  return { ok: true, profile: updated };
}

export async function logoutFamilyProfile(): Promise<void> {
  setStoredSessionToken(null);
  saveLocalCurrentProfile(null);
  try {
    await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ action: 'logout' }),
    });
  } catch {
    // Ignore
  }
}

export async function savePushSubscriptionToServer(
  subscription: PushSubscriptionJSON
): Promise<{ ok: boolean; profile?: UserProfile; error?: string }> {
  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ action: 'subscribe', subscription }),
    });
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      const data = (await res.json()) as { ok?: boolean; profile?: UserProfile; error?: string };
      if (!res.ok) return { ok: false, error: data.error ?? 'Failed to enable alerts.' };
      return { ok: true, profile: data.profile };
    }
  } catch {
    // Fall through
  }
  return { ok: false, error: 'Push alerts require the live hosted app.' };
}

export async function removePushSubscriptionFromServer(): Promise<{
  ok: boolean;
  profile?: UserProfile;
}> {
  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      credentials: 'include',
      body: JSON.stringify({ action: 'unsubscribe' }),
    });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as { profile?: UserProfile };
      return { ok: true, profile: data.profile };
    }
  } catch {
    // Ignore
  }
  return { ok: false };
}
