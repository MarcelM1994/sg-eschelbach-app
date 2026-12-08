/**
 * GET/POST /api/sync-fussballde
 *
 * Gleicht Spielplan und Ergebnisse beider Mannschaften mit fussball.de ab.
 * - Täglich automatisch per Vercel Cron (siehe vercel.json). Vercel sendet dabei
 *   "Authorization: Bearer <CRON_SECRET>", sofern CRON_SECRET gesetzt ist.
 * - Manuell aus dem Trainer-Bereich mit Header "x-admin-pin".
 * - ?dry=1 zeigt nur an, was sich ändern würde.
 *
 * Supabase-Zugang: SUPABASE_SERVICE_ROLE_KEY (falls gesetzt), sonst der öffentliche
 * VITE_SUPABASE_ANON_KEY – die RLS-Policies erlauben Schreibzugriffe auf events.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runSync } from './_lib/syncCore.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  const adminPin = process.env.ADMIN_PIN || process.env.VITE_ADMIN_PIN;
  const viaCron = !!cronSecret && req.headers.authorization === `Bearer ${cronSecret}`;
  const viaPin = !!adminPin && req.headers['x-admin-pin'] === adminPin;
  if (!viaCron && !viaPin) return res.status(401).json({ error: 'Nicht autorisiert' });

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return res.status(500).json({ error: 'Supabase ist auf dem Server nicht konfiguriert' });

  try {
    const result = await runSync({ supabaseUrl, supabaseKey, dryRun: req.query.dry === '1' });
    console.log('[sync-fussballde]', JSON.stringify(result));
    return res.status(result.errors.length && !result.inserted && !result.updated ? 502 : 200).json(result);
  } catch (err) {
    console.error('[sync-fussballde]', err);
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
