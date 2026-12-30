import type { PushSubscription } from 'web-push';
import {
  extractSessionProfileId,
  getProfileById,
  saveProfile,
  toSafeProfile,
} from './_lib/profiles.js';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  try {
    const profileId = extractSessionProfileId(request);
    if (!profileId) {
      return json({ error: 'Sign in first to enable turn alerts.' }, 401);
    }

    const body = (await request.json()) as {
      action?: 'subscribe' | 'unsubscribe';
      subscription?: PushSubscription;
      endpoint?: string;
    };

    const profile = await getProfileById(profileId);
    if (!profile) return json({ error: 'Profile not found.' }, 404);

    if (body.action === 'unsubscribe') {
      const targetEndpoint = body.endpoint ?? body.subscription?.endpoint;
      profile.pushSubscriptions = targetEndpoint
        ? profile.pushSubscriptions.filter((s) => s.endpoint !== targetEndpoint)
        : [];
      profile.updatedAt = new Date().toISOString();
      await saveProfile(profile);
      return json({ ok: true, profile: toSafeProfile(profile) });
    }

    const sub = body.subscription;
    if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return json({ error: 'Invalid Web Push subscription.' }, 400);
    }

    const exists = profile.pushSubscriptions.some((s) => s.endpoint === sub.endpoint);
    if (!exists) {
      profile.pushSubscriptions = [...profile.pushSubscriptions.slice(-4), sub];
      profile.updatedAt = new Date().toISOString();
      await saveProfile(profile);
    }

    return json({ ok: true, profile: toSafeProfile(profile) });
  } catch (error) {
    console.error('[POST /api/push]', error);
    return json({ error: 'Failed to save push subscription.' }, 500);
  }
}
