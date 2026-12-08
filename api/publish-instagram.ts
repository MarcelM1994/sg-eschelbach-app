/**
 * POST /api/publish-instagram
 * Body: { postId?: string, imageUrl: string, caption: string }
 * Header: x-admin-pin
 *
 * Veröffentlicht ein Bild über die Instagram Graph API (Content Publishing):
 *   1) POST /{ig-user-id}/media          (image_url + caption) → creation_id
 *   2) GET  /{creation_id}?fields=status_code  (warten bis FINISHED)
 *   3) POST /{ig-user-id}/media_publish  (creation_id) → media id
 * Voraussetzungen: Instagram Business-/Creator-Account, verknüpfte Facebook-Seite,
 * Long-Lived Access Token mit instagram_content_publish. Das Bild muss öffentlich
 * erreichbar sein (Supabase Storage Bucket "social-media" ist public).
 *
 * Optional (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY): setzt social_posts.status = 'PUBLISHED'.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { allowMethods, requireAdmin } from './_lib/auth.js';

const GRAPH = 'https://graph.facebook.com/v21.0';

interface Body {
  postId?: string;
  imageUrl?: string;
  caption?: string;
}

async function graph<T>(path: string, params: Record<string, string>, method: 'GET' | 'POST' = 'POST'): Promise<T> {
  const url = new URL(`${GRAPH}${path}`);
  const init: RequestInit = { method };
  if (method === 'GET') Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  else init.body = new URLSearchParams(params);
  const r = await fetch(url, init);
  const json = (await r.json()) as T & { error?: { message: string } };
  if (!r.ok || json.error) throw new Error(json.error?.message ?? `Graph API HTTP ${r.status}`);
  return json;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethods(req, res, ['POST'])) return;
  if (!requireAdmin(req, res)) return;

  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const accountId = process.env.INSTAGRAM_ACCOUNT_ID;
  if (!token || !accountId) {
    return res.status(501).json({ error: 'Instagram ist noch nicht konfiguriert (INSTAGRAM_ACCESS_TOKEN / INSTAGRAM_ACCOUNT_ID fehlen)' });
  }

  const { postId, imageUrl, caption } = (req.body ?? {}) as Body;
  if (!imageUrl || !/^https:\/\//.test(imageUrl)) return res.status(400).json({ error: 'imageUrl (öffentliche https-URL) fehlt' });

  try {
    const container = await graph<{ id: string }>(`/${accountId}/media`, {
      image_url: imageUrl,
      caption: (caption ?? '').slice(0, 2200),
      access_token: token,
    });

    // Auf Verarbeitung warten (max. ~20 s)
    for (let i = 0; i < 10; i++) {
      const s = await graph<{ status_code: string }>(`/${container.id}`, { fields: 'status_code', access_token: token }, 'GET');
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR') throw new Error('Instagram konnte das Bild nicht verarbeiten');
      await sleep(2000);
    }

    const published = await graph<{ id: string }>(`/${accountId}/media_publish`, {
      creation_id: container.id,
      access_token: token,
    });

    if (postId) await markPublished(postId).catch(() => {});
    return res.status(200).json({ ok: true, mediaId: published.id });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
  }
}

async function markPublished(postId: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  await fetch(`${url}/rest/v1/social_posts?id=eq.${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ status: 'PUBLISHED', published_at: new Date().toISOString() }),
  });
}
