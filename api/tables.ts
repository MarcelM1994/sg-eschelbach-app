/**
 * GET /api/tables – aktuelle Ligatabellen beider Mannschaften (Quelle: fussball.de).
 * Wird vom Vercel-CDN 1 Stunde zwischengespeichert, damit fussball.de nicht bei jedem Aufruf belastet wird.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { fetchLeagueTable } from './_lib/tables.js';
import { TEAMS } from './_lib/syncCore.js';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const results = await Promise.allSettled(TEAMS.map((t) => fetchLeagueTable(t.teamId, t.squad)));
  const tables = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const errors = results.flatMap((r) => (r.status === 'rejected' ? [String(r.reason?.message ?? r.reason)] : []));
  if (!tables.length) return res.status(502).json({ error: errors.join('; ') || 'Keine Tabellen' });
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).json({ tables, errors });
}
