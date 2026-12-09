import type { Attendance, ClubEvent, Fine, FineCatalogItem, Player } from './types';

export interface FineSuggestion {
  key: string;
  event: ClubEvent;
  player: Player;
  item: FineCatalogItem;
  why: string;
}

const find = (catalog: FineCatalogItem[], re: RegExp) => catalog.find((c) => c.is_active && re.test(c.name));

/**
 * Vorschläge nach vergangenen Terminen:
 *  - Training ohne Rückmeldung (bzw. Trainer hat „nicht dabei“ eingetragen) → „Training gefehlt ohne abmelden“
 *  - Trainer musste die Rückmeldung korrigieren → „In der App falsch oder nicht abgestimmt“
 */
export function buildSuggestions(args: {
  events: ClubEvent[];
  players: Player[];
  attendances: Attendance[];
  fines: Fine[];
  catalog: FineCatalogItem[];
  dismissals: { event_id: string; player_id: string }[];
  from?: string; // YYYY-MM-DD
}): FineSuggestion[] {
  const missed = find(args.catalog, /training gefehlt/i);
  const wrongVote = find(args.catalog, /falsch oder nicht abgestimmt/i);
  const now = Date.now();
  const minStart = Math.max(now - 30 * 86400000, args.from ? new Date(args.from + 'T00:00:00').getTime() : 0);
  const done = new Set([
    ...args.fines.filter((f) => f.event_id).map((f) => `${f.event_id}|${f.player_id}`),
    ...args.dismissals.map((d) => `${d.event_id}|${d.player_id}`),
  ]);
  const att = new Map(args.attendances.map((a) => [`${a.event_id}|${a.player_id}`, a]));
  const out: FineSuggestion[] = [];

  for (const e of args.events) {
    const t = new Date(e.starts_at).getTime();
    if (e.match_status === 'CANCELED' || t < minStart || t + 2 * 3600000 > now) continue;
    for (const p of args.players) {
      if (!p.is_active || p.role === 'STAFF') continue;
      const key = `${e.id}|${p.id}`;
      if (done.has(key)) continue;
      const a = att.get(key);
      const expected = e.squad === 'BOTH' || p.squads.includes(e.squad);
      const override = a?.admin_override_from && a.admin_override_from !== a.status ? a.admin_override_from : null;

      if (e.event_type === 'TRAINING' && expected && missed && (!a || (override === 'NONE' && a.status === 'NO'))) {
        out.push({ key, event: e, player: p, item: missed, why: a ? 'Trainer: nicht da, keine Rückmeldung' : 'keine Rückmeldung' });
      } else if (override && wrongVote) {
        const lbl = { YES: 'Zusage', NO: 'Absage', MAYBE: 'Unsicher', NONE: 'keine Rückmeldung' };
        out.push({ key, event: e, player: p, item: wrongVote, why: `${lbl[override]} → Trainer: ${lbl[a!.status]}` });
      }
    }
  }
  return out.sort((a, b) => b.event.starts_at.localeCompare(a.event.starts_at) || a.player.name.localeCompare(b.player.name, 'de'));
}
