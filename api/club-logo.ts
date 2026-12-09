/**
 * GET /api/club-logo?id=<Vereins-ID>&s=0|2 – Vereinswappen von fussball.de über den eigenen Server
 * (die Geräte der Spieler verbinden sich so nicht mit fussball.de). Wird lange im CDN zwischengespeichert.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';

const VERBAND = '0123456789ABCDEF0123456700004180';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const id = String(req.query.id ?? '');
  if (!/^[A-Z0-9]{32}$/.test(id)) return res.status(400).send('Ungültige ID');
  const format = req.query.s === '2' ? 2 : 0; // 0 = 80 px, 2 = 99 px
  const upstream = await fetch(`https://www.fussball.de/export.media/-/action/getLogo/format/${format}/id/${id}/verband/${VERBAND}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SG2000-Teamplaner/1.0)' },
  });
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) return res.status(404).send('Kein Wappen');
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000');
  return res.status(200).send(Buffer.from(await upstream.arrayBuffer()));
}
