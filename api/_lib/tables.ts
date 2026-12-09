/**
 * Liest die aktuelle Ligatabelle einer Mannschaft von fussball.de
 * (Endpunkt ajax.team.table.nav: Liganame + Tabelle der aktuellen Staffel).
 */
const BASE = 'https://www.fussball.de';
const UA = 'Mozilla/5.0 (compatible; SG2000-Teamplaner/1.0)';

export interface TableRow {
  rank: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals: string; // "35:24"
  diff: number;
  points: number;
  own: boolean;
  trend: 'up' | 'down' | 'same' | null;
  /** Vereins-ID für das Wappen (/api/club-logo?id=…) */
  logoId: string | null;
}

export interface LeagueTable {
  squad: string;
  league: string;
  rows: TableRow[];
  fetchedAt: string;
}

const clean = (s: string) =>
  s.replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/​/g, '').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim();

export async function fetchLeagueTable(teamId: string, squad: string): Promise<LeagueTable> {
  const res = await fetch(`${BASE}/ajax.team.table.nav/-/team-id/${teamId}`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'de-DE' },
  });
  if (!res.ok) throw new Error(`fussball.de HTTP ${res.status}`);
  const html = await res.text();

  const options = [...html.matchAll(/<option[^>]*selected[^>]*>([^<]*)/g)].map((m) => clean(m[1]));
  const league = (options.find((o) => !/^\d{4}\/\d{4}$/.test(o)) ?? '').replace(/^bfv-/, '');

  const rows: TableRow[] = [];
  for (const m of html.matchAll(/<tr( class="([^"]*)")?>([\s\S]*?)<\/tr>/g)) {
    const cls = m[2] ?? '';
    const body = m[3];
    if (cls.includes('thead') || !body.includes('column-rank')) continue;
    const tds = [...body.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
    const cell = (cl: string) => tds.find((t) => t[1].includes(cl));
    const rank = parseInt(clean(cell('column-rank')?.[2] ?? ''), 10);
    const name = clean((body.match(/class="club-name">([\s\S]*?)<\/div>/) ?? [])[1] ?? '');
    const nums = tds.filter((t) => !/column-(icon|rank|club)/.test(t[1])).map((t) => clean(t[2]));
    // Reihenfolge: Sp, G, U, V, Tore, Diff, Pkt
    if (!rank || !name || nums.length < 7) continue;
    const icon = cell('column-icon')?.[2] ?? '';
    rows.push({
      rank,
      team: name,
      played: +nums[0],
      won: +nums[1],
      drawn: +nums[2],
      lost: +nums[3],
      goals: nums[4].replace(/\s/g, ''),
      diff: +nums[5],
      points: +nums[6],
      own: /\bown\b/.test(cls) || body.includes(teamId),
      logoId: body.match(/getLogo\/format\/\d+\/id\/([A-Z0-9]{32})/)?.[1] ?? null,
      trend: icon.includes('up') ? 'up' : icon.includes('down') ? 'down' : icon.includes('right') ? 'same' : null,
    });
  }
  if (!rows.length) throw new Error('Tabelle nicht gefunden');
  return { squad, league, rows, fetchedAt: new Date().toISOString() };
}
