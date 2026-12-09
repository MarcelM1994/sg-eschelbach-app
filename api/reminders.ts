/**
 * GET /api/reminders – täglich per Vercel Cron (vormittags).
 *  1) Erinnert Spieler ohne Rückmeldung an Termine, deren Abstimmung in den nächsten 26 Stunden endet
 *     (Trainings: heute 15 Uhr, Spiele: Abstimmungsschluss bis morgen Vormittag).
 *  2) Meldet Strafen, deren Sofort-Benachrichtigung nicht geklappt hat.
 * Aufruf: Cron (Authorization: Bearer CRON_SECRET) oder Trainer (x-admin-pin). ?dry=1 = nur anzeigen.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { notifyNewFines } from './_lib/fineNotify.js';
import { originOf, sendToPlayers, vapidConfigured, type PushPayload } from './_lib/push.js';
import { berlinParts, responseDeadline, rest, weekdayBerlin } from './_lib/rest.js';

interface Ev { id: string; title: string; event_type: string; squad: string; starts_at: string; match_status: string; opponent: string | null; is_home: boolean | null }
interface Pl { id: string; name: string; role: string; squads: string[]; is_active: boolean }

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const cronSecret = process.env.CRON_SECRET;
  const adminPin = process.env.ADMIN_PIN || process.env.VITE_ADMIN_PIN;
  const ok = (!!cronSecret && req.headers.authorization === `Bearer ${cronSecret}`) || (!!adminPin && req.headers['x-admin-pin'] === adminPin);
  if (!ok) return res.status(401).json({ error: 'Nicht autorisiert' });
  if (!vapidConfigured()) return res.status(200).json({ skipped: 'Push nicht eingerichtet (VAPID-Schlüssel fehlen)' });
  const dry = req.query.dry === '1';

  try {
    const now = Date.now();
    const horizon = now + 26 * 3600000;
    const events = await rest<Ev[]>(
      `events?select=id,title,event_type,squad,starts_at,match_status,opponent,is_home&match_status=neq.CANCELED&event_type=in.(TRAINING,MATCH)` +
      `&starts_at=gte.${new Date(now).toISOString()}&starts_at=lte.${new Date(now + 3 * 86400000).toISOString()}&order=starts_at`,
    );
    const due = events.filter((e) => {
      const d = responseDeadline(e).getTime();
      return d > now && d <= horizon;
    });
    const players = (await rest<Pl[]>('players?select=id,name,role,squads,is_active&is_active=eq.true')).filter((p) => p.role !== 'STAFF');
    const atts = due.length
      ? await rest<{ event_id: string; player_id: string }[]>(`attendances?select=event_id,player_id&event_id=in.(${due.map((e) => e.id).join(',')})`)
      : [];
    const answered = new Set(atts.map((a) => `${a.event_id}|${a.player_id}`));

    const open = new Map<string, Ev[]>();
    for (const e of due) {
      for (const p of players) {
        if (e.squad !== 'BOTH' && !p.squads.includes(e.squad)) continue;
        if (answered.has(`${e.id}|${p.id}`)) continue;
        open.set(p.id, [...(open.get(p.id) ?? []), e]);
      }
    }

    const label = (e: Ev) => {
      const { time } = berlinParts(e.starts_at);
      const dl = berlinParts(responseDeadline(e).toISOString());
      const what = e.event_type === 'TRAINING' ? 'Training' : `Spiel ${e.squad === '2. Mannschaft' ? '(2.) ' : ''}${e.is_home ? 'gegen' : 'bei'} ${e.opponent ?? ''}`.trim();
      return `${what} ${weekdayBerlin(e.starts_at)} ${time} Uhr (Abstimmung bis ${weekdayBerlin(responseDeadline(e).toISOString())} ${dl.time})`;
    };
    const messages = new Map<string, PushPayload>();
    for (const [pid, evs] of open) {
      messages.set(pid, {
        title: '⏰ Bitte noch abstimmen',
        body: evs.map(label).join(' · '),
        url: '/#/termine',
        tag: 'reminder',
      });
    }

    if (dry) return res.status(200).json({ dueEvents: due.map((e) => e.title), reminders: messages.size, sample: [...messages.values()].slice(0, 3) });
    const origin = originOf(req);
    const reminderStats = await sendToPlayers(origin, messages);
    const fineStats = await notifyNewFines(origin);
    return res.status(200).json({ dueEvents: due.length, reminders: messages.size, reminderStats, fineStats });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
