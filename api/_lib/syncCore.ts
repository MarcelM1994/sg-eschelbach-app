/**
 * Gleicht die Spiele beider Mannschaften mit fussball.de ab (Upsert über external_source_id).
 * - neue Spiele werden angelegt (inkl. Spielort und Treffpunkt)
 * - geänderte Anstoßzeiten, Ergebnisse und Status werden aktualisiert
 * - manuell gepflegte Felder (Treffpunkt, Ort, selbst eingetragene Ergebnisse) bleiben erhalten,
 *   solange fussball.de nichts Neueres liefert
 */
import { berlinToIso, fetchTeamMatches, fetchVenue, type FbdeMatch } from './fussballde.js';

export const TEAMS = [
  { teamId: '011MI9D6QO000000VTVG0001VTR8C1K7', squad: '1. Mannschaft' },
  { teamId: '01HONB0IDO000000VV0AG811VUH7UOMJ', squad: '2. Mannschaft' }, // SpG Eschelbach/Dühren 2 Flex
] as const;

const CLUB_KEYWORD = 'Eschelbach';
const HOME_GROUND = 'Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach';
const MEET_MINUTES_BEFORE_MATCH = 75;
const SKIP_KINDS = new Set(['TU']); // Vereinsturniere
const COMPETITION_NAMES: Record<string, string> = {
  'Kreisklasse A': 'Kreisklasse A Sinsheim',
  Kreisfreundschaftsspiel: 'Testspiel',
  Freundschaftsspiel: 'Testspiel',
};

interface EventRow {
  id?: string;
  title: string;
  event_type: 'MATCH';
  squad: string;
  competition: string | null;
  starts_at: string;
  meet_at?: string | null;
  location?: string | null;
  opponent: string;
  is_home: boolean;
  home_score: number | null;
  away_score: number | null;
  match_status: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'CANCELED';
  external_source_id: string;
}

export interface SyncResult {
  inserted: number;
  updated: number;
  unchanged: number;
  changes: string[];
  errors: string[];
}

function seasonWindow(now = new Date()) {
  const y = now.getUTCFullYear();
  const start = now.getUTCMonth() + 1 >= 7 ? y : y - 1;
  return { from: `${start}-07-01`, to: `${start + 1}-07-31` };
}

function toRow(m: FbdeMatch, squad: string): EventRow {
  const isHome = m.homeTeam.includes(CLUB_KEYWORD);
  const opponent = isHome ? m.awayTeam : m.homeTeam;
  const own = squad === '2. Mannschaft' ? 'SG 2000 Eschelbach II' : 'SG 2000 Eschelbach';
  return {
    title: isHome ? `${own} – ${opponent}` : `${opponent} – ${own}`,
    event_type: 'MATCH',
    squad,
    competition: COMPETITION_NAMES[m.competition] ?? m.competition,
    starts_at: berlinToIso(m.date, m.time),
    opponent,
    is_home: isHome,
    home_score: m.homeScore,
    away_score: m.awayScore,
    match_status: m.status === 'finished' ? 'FINISHED' : m.status === 'canceled' ? 'CANCELED' : 'SCHEDULED',
    external_source_id: `fussballde:${m.id}`,
  };
}

const meetFor = (startsAt: string) => new Date(new Date(startsAt).getTime() - MEET_MINUTES_BEFORE_MATCH * 60000).toISOString();
const sameTime = (a?: string | null, b?: string | null) => (a && b ? new Date(a).getTime() === new Date(b).getTime() : a == b);

export async function runSync(opts: { supabaseUrl: string; supabaseKey: string; dryRun?: boolean }): Promise<SyncResult> {
  const { supabaseUrl, supabaseKey, dryRun } = opts;
  const headers = { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json' };
  const rest = `${supabaseUrl.replace(/\/+$/, '').replace(/\/rest\/v1$/, '')}/rest/v1`;
  const result: SyncResult = { inserted: 0, updated: 0, unchanged: 0, changes: [], errors: [] };

  const existingRes = await fetch(
    `${rest}/events?select=id,external_source_id,starts_at,meet_at,location,home_score,away_score,match_status,competition,opponent,is_home,title,squad&external_source_id=like.fussballde:*`,
    { headers },
  );
  if (!existingRes.ok) throw new Error(`Supabase: ${existingRes.status} ${await existingRes.text()}`);
  const existing = new Map((await existingRes.json() as (EventRow & { id: string })[]).map((e) => [e.external_source_id, e]));

  // Von Hand angelegte Spiele (z. B. Testspiele aus dem Vorbereitungsplan): Taucht dasselbe Spiel später auf
  // fussball.de auf, wird der vorhandene Termin übernommen statt doppelt angelegt – Zu-/Absagen bleiben erhalten.
  const manualRes = await fetch(`${rest}/events?select=id,starts_at,squad,location&event_type=eq.MATCH&external_source_id=is.null`, { headers });
  const manual = manualRes.ok ? (await manualRes.json() as { id: string; starts_at: string; squad: string; location: string | null }[]) : [];
  const adopted = new Set<string>();
  const findManual = (row: EventRow) => manual.find((e) => !adopted.has(e.id) && e.squad === row.squad
    && Math.abs(new Date(e.starts_at).getTime() - new Date(row.starts_at).getTime()) <= 3 * 3600_000);

  const { from, to } = seasonWindow();
  const inserts: EventRow[] = [];
  const patches: { id: string; patch: Partial<EventRow>; label: string }[] = [];

  for (const team of TEAMS) {
    let matches: FbdeMatch[];
    try {
      matches = await fetchTeamMatches(team.teamId, from, to);
    } catch (e) {
      result.errors.push(`${team.squad}: ${(e as Error).message}`);
      continue;
    }
    for (const m of matches) {
      if (SKIP_KINDS.has(m.kind)) continue;
      const row = toRow(m, team.squad);
      const old = existing.get(row.external_source_id);
      const upcoming = new Date(row.starts_at).getTime() > Date.now();

      if (!old) {
        const twin = findManual(row);
        if (twin) {
          adopted.add(twin.id);
          const patch: Partial<EventRow> = { ...row, meet_at: meetFor(row.starts_at) };
          delete (patch as Record<string, unknown>).location;
          try {
            const v = await fetchVenue(m.id);
            if (v) patch.location = v.includes(CLUB_KEYWORD) ? HOME_GROUND : v;
          } catch { /* Ort bleibt wie eingetragen */ }
          patches.push({ id: twin.id, patch, label: `${m.date} ${row.title}: mit fussball.de verknüpft` });
          continue;
        }
        let venue: string | null = null;
        if (upcoming || row.is_home) {
          try { venue = await fetchVenue(m.id); } catch { /* Ort ist optional */ }
        }
        row.location = venue && venue.includes(CLUB_KEYWORD) ? HOME_GROUND : venue ?? (row.is_home ? HOME_GROUND : null);
        row.meet_at = meetFor(row.starts_at);
        inserts.push(row);
        result.changes.push(`neu: ${m.date} ${row.title}`);
        continue;
      }

      const patch: Partial<EventRow> = {};
      if (!sameTime(old.starts_at, row.starts_at)) {
        patch.starts_at = row.starts_at;
        patch.meet_at = meetFor(row.starts_at);
      }
      for (const k of ['title', 'competition', 'opponent', 'is_home', 'squad'] as const) {
        if (old[k] !== row[k]) (patch as Record<string, unknown>)[k] = row[k];
      }
      // Ergebnis/Status nur übernehmen, wenn fussball.de etwas hat – manuell eingetragene Ergebnisse bleiben sonst stehen
      const fbdeHasResult = row.match_status === 'FINISHED' || row.match_status === 'CANCELED';
      if (fbdeHasResult || old.match_status === 'SCHEDULED') {
        if (old.match_status !== row.match_status) patch.match_status = row.match_status;
        if (old.home_score !== row.home_score) patch.home_score = row.home_score;
        if (old.away_score !== row.away_score) patch.away_score = row.away_score;
      }
      if (!old.location && upcoming) {
        try {
          const v = await fetchVenue(m.id);
          if (v) patch.location = v.includes(CLUB_KEYWORD) ? HOME_GROUND : v;
        } catch { /* ignorieren */ }
      }
      if (Object.keys(patch).length) {
        patches.push({ id: old.id, patch, label: `${m.date} ${row.title}: ${Object.keys(patch).join(', ')}` });
      } else result.unchanged++;
    }
  }

  if (dryRun) {
    result.inserted = inserts.length;
    result.updated = patches.length;
    result.changes.push(...patches.map((p) => `geändert: ${p.label}`));
    return result;
  }

  if (inserts.length) {
    const r = await fetch(`${rest}/events`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(inserts) });
    if (r.ok) result.inserted = inserts.length;
    else result.errors.push(`Insert: ${r.status} ${await r.text()}`);
  }
  for (const p of patches) {
    const r = await fetch(`${rest}/events?id=eq.${p.id}`, { method: 'PATCH', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(p.patch) });
    if (r.ok) {
      result.updated++;
      result.changes.push(`geändert: ${p.label}`);
    } else result.errors.push(`Update ${p.label}: ${r.status}`);
  }
  return result;
}
