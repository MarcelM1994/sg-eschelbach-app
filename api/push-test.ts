/** POST /api/push-test { endpoint } – schickt eine Test-Benachrichtigung an genau dieses Gerät. */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import webpush from 'web-push';
import { originOf, vapidConfigured } from './_lib/push.js';
import { rest } from './_lib/rest.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!vapidConfigured()) return res.status(400).json({ error: 'Push ist noch nicht eingerichtet' });
  const endpoint = String(req.body?.endpoint ?? '');
  try {
    const subs = await rest<{ endpoint: string; p256dh: string; auth: string }[]>(
      `push_subscriptions?select=endpoint,p256dh,auth&endpoint=eq.${encodeURIComponent(endpoint)}`,
    );
    if (!subs.length) return res.status(404).json({ error: 'Gerät nicht registriert' });
    const origin = originOf(req);
    webpush.setVapidDetails(origin, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    const s = subs[0];
    await webpush.sendNotification(
      { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
      JSON.stringify({ title: 'SG 2000 Eschelbach ⚽', body: 'Benachrichtigungen funktionieren!', url: '/', tag: 'test' }),
    );
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
