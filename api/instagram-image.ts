/** GET /api/instagram-image?u=… – liefert Instagram-Bilder über den eigenen Server aus (nur Meta-CDN-Adressen). */
import type { VercelRequest, VercelResponse } from '@vercel/node';

const ALLOWED = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/i;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  let url: URL;
  try {
    url = new URL(String(req.query.u ?? ''));
  } catch {
    return res.status(400).send('Ungültige Adresse');
  }
  if (url.protocol !== 'https:' || !ALLOWED.test(url.hostname)) return res.status(400).send('Nicht erlaubt');
  const upstream = await fetch(url);
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) return res.status(502).send('Bild nicht verfügbar');
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=86400');
  return res.status(200).send(Buffer.from(await upstream.arrayBuffer()));
}
