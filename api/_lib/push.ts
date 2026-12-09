import webpush from 'web-push';
import { rest } from './rest.js';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

interface Sub { id: string; player_id: string | null; endpoint: string; p256dh: string; auth: string }

export function vapidConfigured() {
  return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function setup(origin: string) {
  if (!vapidConfigured()) throw new Error('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY fehlen in Vercel');
  webpush.setVapidDetails(origin.startsWith('https://') ? origin : 'https://sg-eschelbach-app.vercel.app',
    process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
}

/** Schickt jedem Spieler seine Nachricht an alle registrierten Geräte. Abgelaufene Abos werden gelöscht. */
export async function sendToPlayers(origin: string, messages: Map<string, PushPayload>): Promise<{ sent: number; failed: number; removed: number }> {
  const stats = { sent: 0, failed: 0, removed: 0 };
  const ids = [...messages.keys()];
  if (!ids.length) return stats;
  setup(origin);
  const subs = await rest<Sub[]>(`push_subscriptions?select=*&player_id=in.(${ids.join(',')})`);
  await Promise.all(
    subs.map(async (s) => {
      const msg = messages.get(s.player_id!);
      if (!msg) return;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 6 * 3600 });
        stats.sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) {
          await rest(`push_subscriptions?id=eq.${s.id}`, { method: 'DELETE' }).catch(() => {});
          stats.removed++;
        } else stats.failed++;
      }
    }),
  );
  return stats;
}

export function originOf(req: { headers: Record<string, string | string[] | undefined> }) {
  const host = (req.headers['x-forwarded-host'] ?? req.headers.host) as string | undefined;
  return host ? `https://${host}` : 'https://sg-eschelbach-app.vercel.app';
}
