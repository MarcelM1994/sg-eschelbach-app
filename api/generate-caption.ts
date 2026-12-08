/**
 * POST /api/generate-caption
 * Body: { postType: 'MATCHDAY' | 'RESULT' | 'CUSTOM', event: ClubEvent | null, clubName?: string, notes?: string }
 * Header: x-admin-pin
 *
 * Erzeugt mit der Claude API eine Instagram-Caption + Hashtags.
 * Ohne ANTHROPIC_API_KEY antwortet der Endpoint mit { source: 'unconfigured' } –
 * das Frontend nutzt dann seine lokale Vorlage.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { allowMethods, requireAdmin } from './_lib/auth.js';

const MODEL = 'claude-opus-5-5';

const SYSTEM = `Du schreibst Instagram-Beiträge für einen deutschen Amateur-Fußballverein.
Ton: nahbar, motivierend, vereinsverbunden, mit wenigen passenden Emojis. Keine erfundenen Fakten:
Verwende nur die Angaben aus den Spieldaten (keine Torschützen, Tabellenplätze o. Ä., wenn sie nicht genannt sind).
Caption: 3–8 kurze Zeilen auf Deutsch. Hashtags: 8–15 relevante Hashtags, durch Leerzeichen getrennt.
Antworte ausschließlich im vorgegebenen JSON-Format.`;

interface Body {
  postType?: 'MATCHDAY' | 'RESULT' | 'CUSTOM';
  event?: Record<string, unknown> | null;
  clubName?: string;
  notes?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!allowMethods(req, res, ['POST'])) return;
  if (!requireAdmin(req, res)) return;

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(200).json({ source: 'unconfigured' });
  }

  const body = (req.body ?? {}) as Body;
  const postType = body.postType ?? 'CUSTOM';
  const ev = body.event ?? null;

  const facts = ev
    ? {
        typ: postType === 'MATCHDAY' ? 'Spielankündigung' : postType === 'RESULT' ? 'Ergebnis' : 'Sonstiges',
        mannschaft: ev.squad,
        wettbewerb: ev.competition,
        gegner: ev.opponent,
        heimspiel: ev.is_home,
        anstoss_iso: ev.starts_at,
        anstoss_lokal: ev.starts_at
          ? new Date(String(ev.starts_at)).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
          : null,
        ort: ev.location,
        tore_heim: ev.home_score,
        tore_gast: ev.away_score,
        status: ev.match_status,
      }
    : { typ: 'Sonstiges' };

  const client = new Anthropic();

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: {
              caption: { type: 'string' },
              hashtags: { type: 'string' },
            },
            required: ['caption', 'hashtags'],
            additionalProperties: false,
          },
        },
      },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: `Verein: ${body.clubName ?? 'SG 2000 Eschelbach'}\nSpieldaten (JSON): ${JSON.stringify(facts)}${
            body.notes ? `\nZusätzliche Hinweise vom Trainer: ${body.notes}` : ''
          }\n\nSchreibe Caption und Hashtags.`,
        },
      ],
    });

    if (response.stop_reason === 'refusal') {
      return res.status(200).json({ source: 'refused' });
    }
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return res.status(502).json({ error: 'Leere Antwort' });

    const parsed = JSON.parse(text.text) as { caption: string; hashtags: string };
    return res.status(200).json({ ...parsed, source: 'claude' });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'Rate limit – bitte gleich nochmal versuchen' });
    if (err instanceof Anthropic.AuthenticationError) return res.status(500).json({ error: 'ANTHROPIC_API_KEY ungültig' });
    if (err instanceof Anthropic.APIError) return res.status(502).json({ error: `Claude API: ${err.message}` });
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
