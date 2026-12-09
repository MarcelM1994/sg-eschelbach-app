import { rest } from './rest.js';
import { sendToPlayers, type PushPayload } from './push.js';

interface FineRow { id: string; player_id: string; title: string; amount_cents: number }

const eur = (c: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(c / 100);

/** Benachrichtigt Spieler über noch nicht gemeldete offene Strafen (optional nur bestimmte IDs). */
export async function notifyNewFines(origin: string, ids?: string[]) {
  let q = 'fines?select=id,player_id,title,amount_cents&notified_at=is.null&status=eq.OPEN';
  q += ids?.length
    ? `&id=in.(${ids.map((i) => i.replace(/[^0-9a-f-]/gi, '')).join(',')})`
    : `&created_at=gte.${new Date(Date.now() - 3 * 86400000).toISOString()}`;
  const fines = await rest<FineRow[]>(q);
  if (!fines.length) return { fines: 0, sent: 0, failed: 0, removed: 0 };

  const byPlayer = new Map<string, FineRow[]>();
  for (const f of fines) byPlayer.set(f.player_id, [...(byPlayer.get(f.player_id) ?? []), f]);
  const messages = new Map<string, PushPayload>();
  for (const [pid, fs] of byPlayer) {
    const sum = fs.reduce((s, f) => s + f.amount_cents, 0);
    messages.set(pid, {
      title: fs.length === 1 ? '💸 Neue Strafe' : `💸 ${fs.length} neue Strafen`,
      body: `${fs.map((f) => `${f.title} (${eur(f.amount_cents)})`).join(', ')}${fs.length > 1 ? ` – zusammen ${eur(sum)}` : ''}. Tippen zum Bezahlen.`,
      url: '/#/strafen',
      tag: 'fines',
    });
  }
  const stats = await sendToPlayers(origin, messages);
  await rest(`fines?id=in.(${fines.map((f) => f.id).join(',')})`, {
    method: 'PATCH',
    body: JSON.stringify({ notified_at: new Date().toISOString() }),
  });
  return { fines: fines.length, ...stats };
}
