/**
 * GET /api/image – liefert fremde Bilder über den eigenen Server aus, damit die Geräte der Spieler
 * keine Verbindung zu Meta bzw. fussball.de aufbauen. (Eine Funktion für beides: Vercel Hobby erlaubt max. 12.)
 *   ?u=<https-Adresse>          Instagram-Bilder (nur Meta-CDN-Adressen)
 *   ?logo=<Vereins-ID>&s=0|2    Vereinswappen von fussball.de (0 = 80 px, 2 = 99 px)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';

const INSTAGRAM_HOSTS = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i;
const VERBAND = '0123456789ABCDEF0123456700004180';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  let upstreamUrl: string;
  let cache: string;

  if (req.query.logo != null) {
    const id = String(req.query.logo);
    if (!/^[A-Z0-9]{32}$/.test(id)) return res.status(400).send('Ungültige ID');
    const format = req.query.s === '2' ? 2 : 0;
    upstreamUrl = `https://www.fussball.de/export.media/-/action/getLogo/format/${format}/id/${id}/verband/${VERBAND}`;
    cache = 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=2592000';
  } else {
    let url: URL;
    try {
      url = new URL(String(req.query.u ?? ''));
    } catch {
      return res.status(400).send('Ungültige Adresse');
    }
    if (url.protocol !== 'https:' || !INSTAGRAM_HOSTS.test(url.hostname)) return res.status(400).send('Nicht erlaubt');
    upstreamUrl = url.href;
    cache = 'public, s-maxage=86400, max-age=86400';
  }

  const upstream = await fetch(upstreamUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SG2000-Vereins-App/1.0)' } });
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) return res.status(404).send('Bild nicht verfügbar');
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  return res.status(200).send(Buffer.from(await upstream.arrayBuffer()));
}
