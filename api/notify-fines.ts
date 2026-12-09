/**
 * POST /api/notify-fines { ids: string[] }
 * Wird nach dem Eintragen von Strafen aufgerufen. Benachrichtigt nur über Strafen, die noch
 * nicht gemeldet wurden und höchstens 15 Minuten alt sind (Schutz vor Spam).
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { notifyNewFines } from './_lib/fineNotify.js';
import { originOf, vapidConfigured } from './_lib/push.js';
import { rest } from './_lib/rest.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!vapidConfigured()) return res.status(200).json({ skipped: 'Push nicht eingerichtet' });
  const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 100) : [];
  if (!ids.length) return res.status(400).json({ error: 'ids fehlen' });
  try {
    const since = new Date(Date.now() - 15 * 60000).toISOString();
    const fresh = await rest<{ id: string }[]>(
      `fines?select=id&created_at=gte.${since}&id=in.(${ids.map((i) => String(i).replace(/[^0-9a-f-]/gi, '')).join(',')})`,
    );
    const result = await notifyNewFines(originOf(req), fresh.map((f) => f.id));
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
