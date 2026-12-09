/**
 * GET /api/instagram-feed – Profil + neueste Beiträge des Vereins-Instagram (Instagram Graph API).
 * Nutzt dieselben Zugangsdaten wie /api/publish-instagram (INSTAGRAM_ACCESS_TOKEN, INSTAGRAM_ACCOUNT_ID).
 * Bilder werden über /api/instagram-image ausgeliefert, damit Besucher keine Verbindung zu Meta aufbauen.
 * CDN-Cache: 1 Stunde.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';

const GRAPH = 'https://graph.facebook.com/v21.0';

interface Media {
  id: string; caption?: string; media_type: string; media_url?: string; thumbnail_url?: string; permalink: string; timestamp: string;
}

const proxied = (u?: string) => (u ? `/api/instagram-image?u=${encodeURIComponent(u)}` : null);

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const id = process.env.INSTAGRAM_ACCOUNT_ID;
  if (!token || !id) return res.status(200).json({ configured: false });
  try {
    const [profileRes, mediaRes] = await Promise.all([
      fetch(`${GRAPH}/${id}?fields=username,name,followers_count,media_count,profile_picture_url&access_token=${encodeURIComponent(token)}`),
      fetch(`${GRAPH}/${id}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=9&access_token=${encodeURIComponent(token)}`),
    ]);
    const profile = await profileRes.json();
    const media = await mediaRes.json();
    if (!profileRes.ok || !mediaRes.ok) throw new Error(profile?.error?.message || media?.error?.message || 'Instagram-Fehler');
    const posts = (media.data as Media[]).map((m) => ({
      id: m.id,
      caption: (m.caption ?? '').slice(0, 200),
      type: m.media_type,
      image: proxied(m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url),
      permalink: m.permalink,
      timestamp: m.timestamp,
    })).filter((p) => p.image);
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({
      configured: true,
      profile: {
        username: profile.username, name: profile.name, followers: profile.followers_count, posts: profile.media_count,
        picture: proxied(profile.profile_picture_url),
      },
      posts,
    });
  } catch (err) {
    return res.status(502).json({ configured: true, error: err instanceof Error ? err.message : String(err) });
  }
}
