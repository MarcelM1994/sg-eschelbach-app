/**
 * Liest den Spielplan einer Mannschaft von fussball.de.
 * Ergebnisse sind dort über eine Webfont verschleiert; die Ziffern werden über
 * die Glyphen-Namen der Font ("zero" … "nine") zurückübersetzt.
 */
import opentype from 'opentype.js';

const BASE = 'https://www.fussball.de';
const UA = 'Mozilla/5.0 (compatible; SG-Eschelbach-Teamplaner/1.0)';

export interface FbdeMatch {
  id: string;
  date: string; // YYYY-MM-DD (Ortszeit)
  time: string; // HH:MM (Ortszeit)
  competition: string;
  kind: string; // ME = Meisterschaft, PO = Pokal, FS = Freundschaftsspiel, TU = Turnier …
  homeTeam: string;
  awayTeam: string;
  homeScore: number | null;
  awayScore: number | null;
  status: 'scheduled' | 'finished' | 'canceled';
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'de-DE' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`fussball.de HTTP ${res.status} für ${url}`);
  return res;
}

const DIGITS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', hyphen: '-',
};

export async function loadFontMap(fontId: string): Promise<Map<number, string>> {
  const buf = await (await get(`${BASE}/export.fontface/-/format/woff/id/${fontId}/type/font`)).arrayBuffer();
  const font = opentype.parse(buf);
  const map = new Map<number, string>();
  for (let i = 0; i < font.glyphs.length; i++) {
    const g = font.glyphs.get(i);
    const d = g.name ? DIGITS[g.name] : undefined;
    if (!d) continue;
    for (const u of g.unicodes ?? (g.unicode ? [g.unicode] : [])) map.set(u, d);
  }
  return map;
}

export const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

export const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
export const cleanName = (s: string) => s.replace(/​/g, '').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ').trim();

/** Spielplan einer Mannschaft im Zeitraum [from, to] (YYYY-MM-DD). */
export async function fetchTeamMatches(teamId: string, from: string, to: string): Promise<FbdeMatch[]> {
  const html = await (
    await get(`${BASE}/ajax.team.matchplan/-/mode/PAGE/team-id/${teamId}/max/200/datum-von/${from}/datum-bis/${to}`)
  ).text();

  const fontId = html.match(/data-obfuscation="([^"]+)"/)?.[1];
  const fontMap = fontId ? await loadFontMap(fontId) : new Map<number, string>();
  const decode = (s: string) =>
    [...decodeEntities(s)].map((c) => (c.codePointAt(0)! >= 0xe000 ? fontMap.get(c.codePointAt(0)!) ?? '?' : c)).join('');

  const body = html.slice(html.indexOf('<tbody'));
  const blocks = body.split('<tr class="row-headline visible-small">').slice(1);
  const out: FbdeMatch[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const head = stripTags(block.split('</tr>')[0]);
    const m = head.match(/(\d{2})\.(\d{2})\.(\d{4}) - (\d{2}:\d{2}) Uhr \| (.+)$/);
    const id = block.match(/\/-\/spiel\/([A-Z0-9]+)/)?.[1];
    if (!m || !id) continue; // spielfrei o. Ä.

    const clubs = [...block.matchAll(/<div class="club-name">\s*([\s\S]*?)\s*<\/div>/g)].map((x) => cleanName(stripTags(x[1])));
    if (clubs.length < 2) continue;

    const scoreCell = block.match(/class="column-score">([\s\S]*?)<\/td>/)?.[1] ?? '';
    const left = scoreCell.match(/score-left">([\s\S]*?)<\/span>/)?.[1];
    const right = scoreCell.match(/score-right">([\s\S]*?)<\/span>/)?.[1];
    // Zeilen ohne Ergebnis-Spans sind Hinweise auf verlegte Spiele ("neuer Termin …") → überspringen
    if (left === undefined || right === undefined) {
      if (/abges|ausfall|annul/i.test(stripTags(scoreCell))) {
        // abgesagt ohne neuen Termin
      } else continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);

    const hs = left !== undefined ? decode(left.replace(/<[^>]+>/g, '')).trim() : '';
    const as = right !== undefined ? decode(right.replace(/<[^>]+>/g, '')).trim() : '';
    const finished = /^\d+$/.test(hs) && /^\d+$/.test(as);
    const canceled = /abges|ausfall|annul/i.test(stripTags(scoreCell));

    out.push({
      id,
      date: `${m[3]}-${m[2]}-${m[1]}`,
      time: m[4],
      competition: m[5].trim(),
      kind: block.match(/<a>([A-Z]+) \| \d+<\/a>/)?.[1] ?? '',
      homeTeam: clubs[0],
      awayTeam: clubs[1],
      homeScore: finished ? Number(hs) : null,
      awayScore: finished ? Number(as) : null,
      status: canceled ? 'canceled' : finished ? 'finished' : 'scheduled',
    });
  }
  return out;
}

/** Spielort (Adresse) von der Spieldetailseite. */
export async function fetchVenue(matchId: string): Promise<string | null> {
  const html = await (await get(`${BASE}/spiel/x/-/spiel/${matchId}`)).text();
  const i = html.indexOf('class="location"');
  if (i < 0) return null;
  let seg = html.slice(i, i + 800);
  seg = seg.slice(seg.indexOf('>') + 1).split('<div')[0];
  const text = stripTags(seg);
  return text ? text.replace(/^(Kunst)?[Rr]asenplatz, /, 'Sportplatz ') : null;
}

/** Ortszeit Europe/Berlin → ISO (UTC), sommerzeitsicher. */
export function berlinToIso(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offset = (ts: number) => {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(ts));
    const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
    return (Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - ts) / 60000;
  };
  let ts = guess - offset(guess) * 60000;
  ts = guess - offset(ts) * 60000;
  return new Date(ts).toISOString();
}
