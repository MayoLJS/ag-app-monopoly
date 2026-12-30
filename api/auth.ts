import crypto from 'node:crypto';
import { metric } from '@vercel/functions';
import {
  buildSessionCookieHeader,
  extractSessionProfileId,
  hashPin,
  makeInitials,
  readAllProfiles,
  sanitizeWhatsappNumber,
  saveProfile,
  signSessionToken,
  toProfileSummary,
  toSafeProfile,
  verifyPin,
  type StoredProfile,
} from './_lib/profiles.js';
import { getVapidPublicKey } from './_lib/push.js';

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  try {
    const profiles = await readAllProfiles();
    const sessionProfileId = extractSessionProfileId(request);
    const current = sessionProfileId
      ? profiles.find((p) => p.id === sessionProfileId) ?? null
      : null;

    return json({
      profile: current ? toSafeProfile(current) : null,
      profilesSummary: profiles.map(toProfileSummary),
      vapidPublicKey: getVapidPublicKey(),
    });
  } catch (error) {
    console.error('[GET /api/auth]', error);
    return json({ error: 'Failed to load family profiles' }, 500);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as {
      action?: 'register' | 'login' | 'update' | 'logout';
      profileId?: string;
      name?: string;
      pin?: string;
      token?: string;
      color?: string;
      whatsappNumber?: string;
    };

    const action = body?.action;

    if (action === 'logout') {
      return json(
        { ok: true },
        200,
        { 'Set-Cookie': buildSessionCookieHeader(null) }
      );
    }

    if (action === 'register') {
      const name = (body.name ?? '').trim();
      const pin = (body.pin ?? '').trim();
      const token = (body.token ?? '🎩').trim() || '🎩';
      const color = (body.color ?? '#10b981').trim() || '#10b981';

      if (name.length < 2 || name.length > 24) {
        return json({ error: 'Display name must be between 2 and 24 characters.' }, 400);
      }
      if (!/^\d{4}$/.test(pin)) {
        return json({ error: 'PIN must be exactly 4 digits.' }, 400);
      }

      const existing = await readAllProfiles();
      if (existing.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        return json(
          { error: `A family profile named "${name}" already exists. Sign in with your PIN instead!` },
          409
        );
      }

      const now = new Date().toISOString();
      const { salt, hash } = hashPin(pin);
      const profile: StoredProfile = {
        id: `usr-${crypto.randomBytes(6).toString('hex')}`,
        name,
        initials: makeInitials(name),
        token,
        color,
        whatsappNumber: sanitizeWhatsappNumber(body.whatsappNumber),
        pinSalt: salt,
        pinHash: hash,
        pushSubscriptions: [],
        createdAt: now,
        updatedAt: now,
      };

      await saveProfile(profile);
      const sessionToken = signSessionToken(profile.id);
      metric('auth.register', 1, { outcome: 'success' });

      return json(
        {
          profile: toSafeProfile(profile),
          sessionToken,
          profilesSummary: [...existing, profile].map(toProfileSummary),
        },
        201,
        { 'Set-Cookie': buildSessionCookieHeader(sessionToken) }
      );
    }

    if (action === 'login') {
      const pin = (body.pin ?? '').trim();
      if (!/^\d{4}$/.test(pin)) {
        return json({ error: 'Enter your 4-digit PIN.' }, 400);
      }

      const existing = await readAllProfiles();
      const target = body.profileId
        ? existing.find((p) => p.id === body.profileId)
        : body.name
        ? existing.find((p) => p.name.toLowerCase() === body.name!.trim().toLowerCase())
        : undefined;

      if (!target || !verifyPin(pin, target.pinSalt, target.pinHash)) {
        metric('auth.login', 1, { outcome: 'invalid' });
        return json({ error: 'Incorrect PIN. Please try again.' }, 401);
      }

      const sessionToken = signSessionToken(target.id);
      metric('auth.login', 1, { outcome: 'success' });

      return json(
        {
          profile: toSafeProfile(target),
          sessionToken,
          profilesSummary: existing.map(toProfileSummary),
        },
        200,
        { 'Set-Cookie': buildSessionCookieHeader(sessionToken) }
      );
    }

    if (action === 'update') {
      const sessionProfileId = extractSessionProfileId(request);
      if (!sessionProfileId) {
        return json({ error: 'Sign in first to update your profile.' }, 401);
      }
      const existing = await readAllProfiles();
      const current = existing.find((p) => p.id === sessionProfileId);
      if (!current) return json({ error: 'Profile not found.' }, 404);

      const updated: StoredProfile = {
        ...current,
        token: body.token?.trim() || current.token,
        color: body.color?.trim() || current.color,
        whatsappNumber:
          body.whatsappNumber !== undefined
            ? sanitizeWhatsappNumber(body.whatsappNumber)
            : current.whatsappNumber,
        updatedAt: new Date().toISOString(),
      };
      await saveProfile(updated);

      return json({
        profile: toSafeProfile(updated),
        profilesSummary: existing
          .map((p) => (p.id === updated.id ? updated : p))
          .map(toProfileSummary),
      });
    }

    return json({ error: 'Unsupported auth action' }, 400);
  } catch (error) {
    console.error('[POST /api/auth]', error);
    return json({ error: 'Authentication request failed' }, 500);
  }
}
