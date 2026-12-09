/**
 * Toranalyse: Tore und Gegentore aller Teams einer Liga in 15-Minuten-Abschnitten.
 *
 * Quelle fussball.de:
 *  - ajax.team.table.nav  → Staffel-ID + Tabelle (Platzierung)
 *  - ajax.team.table.cross → Kreuztabelle mit allen Spiel-IDs und (verschleierten) Ergebnissen
 *  - Spielseite /spiel/…  → Attribut data-match-events mit Torminuten im Klartext
 *
 * Bereits ausgewertete Spiele werden in Supabase (match_goal_events) zwischengespeichert,
 * sodass nach einem Spieltag nur die neuen Spiele abgerufen werden.
 */
import { cleanName, decodeEntities, loadFontMap, stripTags } from './fussballde.js';
import { fetchLeagueTable } from './tables.js';
import { rest } from './rest.js';

const BASE = 'https://www.fussball.de';
const UA = 'Mozilla/5.0 (compatible; SG2000-Vereins-App/1.0)';

export const INTERVALS = ['0–15', '16–30', '31–45', '46–60', '61–75', '76–90'] as const;

export interface Goal { m: number; h: 1 | 2; t: 'home' | 'away' }

export interface MatchGoals {
  match_id: string;
  staffel: string;
  home: string;
  away: string;
  home_score: number;
  away_score: number;
  goals: Goal[];
  duration: number;
}

export interface Split { for: number[]; against: number[] }
export interface TeamGoals {
  team: string;
  rank: number;
  own: boolean;
  logoId: string | null;
  games: number;
  gamesHome: number;
  gamesAway: number;
  home: Split;
  away: Split;
}

export interface GoalAnalysis {
  squad: string;
  league: string;
  teams: TeamGoals[];
  matchesPlayed: number;
  matchesCounted: number;
  /** Spiele, bei denen die Torminuten nicht zum Ergebnis passen (z. B. fehlende Einträge im Spielbericht) */
  incompleteReports: number;
  complete: boolean;
  cached: boolean;
  fetchedAt: string;
}

async function getText(url: string, tries = 2): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'de-DE' } });
      if (!res.ok) throw new Error(`fussball.de HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

/** Abschnitt 0–5 für eine Torminute. Nachspielzeit zählt zum Ende der jeweiligen Halbzeit. */
export function bucket(minute: number, half: 1 | 2, duration = 90): number {
  const halfLen = duration / 2;
  let m = Number.isFinite(minute) ? minute : 0;
  if (half === 1) m = Math.min(Math.max(m, 1), halfLen);
  else m = Math.min(Math.max(m, halfLen + 1), duration);
  return Math.min(5, Math.max(0, Math.ceil(m / 15) - 1));
}

interface CrossMatch { id: string; homeScore: number; awayScore: number }

/** Alle gespielten Spiele der Staffel aus der Kreuztabelle */
async function fetchPlayedMatches(saison: string, staffel: string, teamId: string): Promise<CrossMatch[]> {
  const html = await getText(`${BASE}/ajax.team.table.cross/-/saison/${saison}/staffel/${staffel}/team-id/${teamId}`);
  const fontIds = [...new Set([...html.matchAll(/data-obfuscation="([^"]+)"/g)].map((m) => m[1]))];
  const maps = new Map<string, Map<number, string>>();
  await Promise.all(fontIds.map(async (id) => maps.set(id, await loadFontMap(id))));
  const decodeSpan = (span: string | undefined) => {
    if (!span) return '';
    const font = span.match(/data-obfuscation="([^"]+)"/)?.[1];
    const inner = span.replace(/<[^>]+>/g, '');
    const map = font ? maps.get(font) : undefined;
    return [...decodeEntities(inner)].map((c) => (c.codePointAt(0)! >= 0xe000 ? map?.get(c.codePointAt(0)!) ?? '?' : c)).join('').trim();
  };

  const out: CrossMatch[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a href="[^"]*\/-\/spiel\/([A-Z0-9]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const [, id, body] = m;
    if (seen.has(id)) continue;
    const l = decodeSpan(body.match(/<span[^>]*score-left[^>]*>[\s\S]*?<\/span>/)?.[0]);
    const r = decodeSpan(body.match(/<span[^>]*score-right[^>]*>[\s\S]*?<\/span>/)?.[0]);
    if (!/^\d+$/.test(l) || !/^\d+$/.test(r)) continue; // noch nicht gespielt / abgesagt
    seen.add(id);
    out.push({ id, homeScore: +l, awayScore: +r });
  }
  return out;
}

/** Torminuten eines Spiels von der Spielseite */
export async function fetchMatchGoals(id: string, staffel: string, score: { homeScore: number; awayScore: number }): Promise<MatchGoals> {
  const html = await getText(`${BASE}/spiel/x/-/spiel/${id}`);
  const name = (cls: string, inner: RegExp) => {
    const i = html.indexOf(`class="${cls}"`);
    if (i < 0) return '';
    return cleanName(stripTags(html.slice(i, i + 4000).match(inner)?.[1] ?? ''));
  };
  const clubName = /class="club-name">([\s\S]*?)<\/div>/;
  const teamName = /class="team-name">\s*<a[^>]*>([\s\S]*?)<\/a>/;
  const home = name('info-home', clubName) || name('team-home', teamName);
  const away = name('info-away', clubName) || name('team-away', teamName);
  if (!home || !away) throw new Error(`Spiel ${id}: Mannschaften nicht gefunden`);

  const raw = html.match(/data-match-events="([^"]*)"/)?.[1];
  const goals: Goal[] = [];
  let duration = 90;
  if (raw) {
    const data = JSON.parse(decodeEntities(raw).replace(/'/g, '"')) as Record<string, unknown>;
    if (typeof data.duration === 'number') duration = data.duration;
    for (const [key, half] of [['first-half', 1], ['second-half', 2]] as const) {
      const part = data[key] as { events?: { time: string; type: string; team: string }[] } | undefined;
      for (const e of part?.events ?? []) {
        if (!/goal/.test(e.type) || /miss|fail/.test(e.type)) continue;
        if (e.team !== 'home' && e.team !== 'away') continue;
        goals.push({ m: parseInt(String(e.time), 10), h: half, t: e.team });
      }
    }
  }
  return { match_id: id, staffel, home, away, home_score: score.homeScore, away_score: score.awayScore, goals, duration };
}

async function pool<T, R>(items: T[], limit: number, deadline: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length && Date.now() < deadline) {
      const item = items[i++];
      try { out.push(await fn(item)); } catch (e) { console.warn('[goals]', e instanceof Error ? e.message : e); }
    }
  }));
  return out;
}

export async function buildGoalAnalysis(teamId: string, squad: string, budgetMs = 40_000): Promise<GoalAnalysis> {
  const deadline = Date.now() + budgetMs;
  const nav = await getText(`${BASE}/ajax.team.table.nav/-/team-id/${teamId}`);
  const link = nav.match(/ajax\.team\.table\.cross\/-\/saison\/(\d+)\/staffel\/([A-Z0-9-]+)/);
  if (!link) throw new Error('Staffel auf fussball.de nicht gefunden');
  const [, saison, staffel] = link;

  const [table, played] = await Promise.all([fetchLeagueTable(teamId, squad), fetchPlayedMatches(saison, staffel, teamId)]);

  // Zwischenspeicher lesen (Tabelle fehlt, wenn Update 5 noch nicht eingespielt ist → ohne Cache weiter)
  let cacheOk = true;
  const cached = new Map<string, MatchGoals>();
  try {
    const rows = await rest<MatchGoals[]>(`match_goal_events?select=*&staffel=eq.${encodeURIComponent(staffel)}`);
    rows.forEach((r) => cached.set(r.match_id, r));
  } catch (e) {
    cacheOk = false;
    console.warn('[goals] Cache nicht verfügbar:', e instanceof Error ? e.message : e);
  }

  const todo = played.filter((p) => {
    const c = cached.get(p.id);
    return !c || c.home_score !== p.homeScore || c.away_score !== p.awayScore;
  });
  const fresh = await pool(todo, 6, deadline, (p) => fetchMatchGoals(p.id, staffel, p));
  fresh.forEach((m) => cached.set(m.match_id, m));

  if (cacheOk && fresh.length) {
    try {
      await rest('match_goal_events', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(fresh.map((m) => ({ ...m, fetched_at: new Date().toISOString() }))),
      });
    } catch (e) {
      console.warn('[goals] Cache schreiben fehlgeschlagen:', e instanceof Error ? e.message : e);
    }
  }

  // Auswerten
  const zero = () => [0, 0, 0, 0, 0, 0];
  const teams = new Map<string, TeamGoals>();
  for (const r of table.rows) {
    teams.set(norm(r.team), {
      team: r.team, rank: r.rank, own: r.own, logoId: r.logoId, games: 0, gamesHome: 0, gamesAway: 0,
      home: { for: zero(), against: zero() }, away: { for: zero(), against: zero() },
    });
  }
  const findTeam = (name: string) => {
    const n = norm(name);
    return teams.get(n) ?? [...teams.entries()].find(([k]) => k.includes(n) || n.includes(k))?.[1];
  };

  let counted = 0;
  let incomplete = 0;
  for (const p of played) {
    const m = cached.get(p.id);
    if (!m) continue;
    const h = findTeam(m.home);
    const a = findTeam(m.away);
    if (!h || !a) continue; // z. B. zurückgezogene Mannschaft
    counted++;
    h.games++; h.gamesHome++;
    a.games++; a.gamesAway++;
    const hg = m.goals.filter((g) => g.t === 'home').length;
    const ag = m.goals.filter((g) => g.t === 'away').length;
    if (hg !== m.home_score || ag !== m.away_score) incomplete++;
    for (const g of m.goals) {
      const b = bucket(g.m, g.h, m.duration);
      if (g.t === 'home') { h.home.for[b]++; a.away.against[b]++; } else { a.away.for[b]++; h.home.against[b]++; }
    }
  }

  return {
    squad,
    league: table.league,
    teams: [...teams.values()].sort((x, y) => x.rank - y.rank),
    matchesPlayed: played.length,
    matchesCounted: counted,
    incompleteReports: incomplete,
    complete: counted >= played.length,
    cached: cacheOk,
    fetchedAt: new Date().toISOString(),
  };
}
