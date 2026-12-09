/**
 * GET /api/goal-analysis?squad=1|2 – Toranalyse der Liga (Tore/Gegentore in 15-Minuten-Abschnitten).
 * Quelle: Spielberichte auf fussball.de. Neue Spiele werden in Supabase zwischengespeichert;
 * die fertige Auswertung hält das Vercel-CDN eine Stunde vor.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { buildGoalAnalysis } from './_lib/goals.js';
import { TEAMS } from './_lib/syncCore.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const idx = req.query.squad === '2' ? 1 : 0;
  const team = TEAMS[idx];
  if (!team) return res.status(404).json({ error: 'Mannschaft nicht gefunden' });
  try {
    const analysis = await buildGoalAnalysis(team.teamId, team.squad, 45_000);
    // Unvollständig (Zeitlimit erreicht) → nur kurz cachen, damit der nächste Aufruf den Rest holt
    res.setHeader('Cache-Control', analysis.complete ? 's-maxage=3600, stale-while-revalidate=86400' : 's-maxage=15');
    return res.status(200).json(analysis);
  } catch (err) {
    console.error('[goal-analysis]', err);
    return res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
