import { metric } from '@vercel/functions';
import * as webpush from 'web-push';
import { getProfileById, saveProfile } from './profiles.js';

let configured = false;

function ensureVapidConfigured(): boolean {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:family-tycoon@vercel.app';
  if (!pub || !priv) return false;
  if (!configured) {
    webpush.setVapidDetails(subject, pub, priv);
    configured = true;
  }
  return true;
}

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export async function sendPushToProfile(
  profileId: string,
  payload: PushNotificationPayload
): Promise<{ sent: number; failed: number }> {
  if (!ensureVapidConfigured()) {
    return { sent: 0, failed: 0 };
  }

  const profile = await getProfileById(profileId);
  if (!profile || profile.pushSubscriptions.length === 0) {
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;
  const validSubs = [...profile.pushSubscriptions];
  const expiredEndpoints = new Set<string>();

  await Promise.all(
    validSubs.map(async (sub) => {
      try {
        await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 60 * 60 * 12 });
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    profile.pushSubscriptions = profile.pushSubscriptions.filter(
      (s) => !expiredEndpoints.has(s.endpoint)
    );
    profile.updatedAt = new Date().toISOString();
    await saveProfile(profile);
  }

  if (sent > 0) metric('push.sent', sent, { outcome: 'success' });
  if (failed > 0) metric('push.sent', failed, { outcome: 'error' });

  return { sent, failed };
}
