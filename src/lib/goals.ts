/** Toranalyse: Typen und Auswertung (Daten von /api/goal-analysis). */

export const INTERVALS = ['0–15', '16–30', '31–45', '46–60', '61–75', '76–90'] as const;

export interface Split { for: number[]; against: number[] }
export interface TeamGoals {
  team: string;
  rank: number;
  own: boolean;
  logoId?: string | null;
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
  incompleteReports: number;
  complete: boolean;
  cached: boolean;
  fetchedAt: string;
}

export type Venue = 'all' | 'home' | 'away';

/** Werte eines Teams für einen Spielfilter */
export interface TeamView {
  team: TeamGoals;
  games: number;
  for: number[];
  against: number[];
}

export function viewOf(t: TeamGoals, venue: Venue): TeamView {
  if (venue === 'home') return { team: t, games: t.gamesHome, for: t.home.for, against: t.home.against };
  if (venue === 'away') return { team: t, games: t.gamesAway, for: t.away.for, against: t.away.against };
  return {
    team: t,
    games: t.games,
    for: t.home.for.map((v, i) => v + t.away.for[i]),
    against: t.home.against.map((v, i) => v + t.away.against[i]),
  };
}

export const perGame = (v: TeamView): TeamView => {
  const g = v.games || 1;
  return { ...v, for: v.for.map((x) => x / g), against: v.against.map((x) => x / g) };
};

export const sum = (a: number[], idx: number[] = [0, 1, 2, 3, 4, 5]) => idx.reduce((s, i) => s + a[i], 0);
export const pct = (v: number, tot: number) => (tot ? Math.round((100 * v) / tot) : 0);
export const fmt = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
export const signed = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);

/** Abschnitte mit den meisten Werten, z. B. "31–45 / 76–90" */
export function topIntervals(a: number[]): string {
  const mx = Math.max(...a);
  if (!mx) return '–';
  return a.flatMap((v, i) => (v === mx ? [INTERVALS[i]] : [])).join(' / ');
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
export function findTeam(a: GoalAnalysis | null | undefined, name: string | null | undefined): TeamGoals | undefined {
  if (!a || !name) return undefined;
  const n = norm(name);
  return a.teams.find((t) => norm(t.team) === n) ?? a.teams.find((t) => norm(t.team).includes(n) || n.includes(norm(t.team)));
}

/** Gefahren- und Chancenfenster (Werte pro Spiel) */
export function windows(us: TeamView, them: TeamView): { danger: number; chance: number } {
  const gU = us.games || 1, gT = them.games || 1;
  let danger = 0, chance = 0, ds = -1, cs = -1;
  for (let i = 0; i < 6; i++) {
    const d = them.for[i] / gT + us.against[i] / gU;
    const c = us.for[i] / gU + them.against[i] / gT;
    if (d > ds) { ds = d; danger = i; }
    if (c > cs) { cs = c; chance = i; }
  }
  return { danger, chance };
}

export interface CheckItem { kind: 'danger' | 'chance' | 'note' | 'info'; text: string; flag?: string }

/**
 * Gegnercheck aus Sicht der eigenen Mannschaft (abgeleitet aus allen bisherigen Spielen).
 * `isHome`: Spielen wir zu Hause?
 */
export function opponentCheck(own: TeamGoals, opp: TeamGoals, isHome: boolean, ownLabel: string): CheckItem[] {
  const A = viewOf(own, 'all'), B = viewOf(opp, 'all');
  const gA = A.games || 1, gB = B.games || 1;
  const H1 = [0, 1, 2], H2 = [3, 4, 5];
  const tA = sum(A.for), cA = sum(A.against), tB = sum(B.for), cB = sum(B.against);
  const sd = (v: number, tot: number) => `${pct(v, tot)} % (${v})`;
  const items: CheckItem[] = [];
  const o = opp.team;

  items.push({
    kind: 'info',
    text: `Gesamtbild: ${o} (Platz ${opp.rank}) kommt auf Ø ${fmt(tB / gB)} Tore und ${fmt(cB / gB)} Gegentore pro Spiel, ${ownLabel} (Platz ${own.rank}) auf Ø ${fmt(tA / gA)} zu ${fmt(cA / gA)}.`,
  });

  const vA = viewOf(own, isHome ? 'home' : 'away'), vB = viewOf(opp, isHome ? 'away' : 'home');
  if (vA.games > 0 && vB.games > 0) {
    const oT = sum(vA.for), oC = sum(vA.against), tT = sum(vB.for), tC = sum(vB.against);
    const dOur = (oT - oC) / vA.games, dTheir = (tT - tC) / vB.games;
    const flag = dOur - dTheir >= 1 ? 'Am Spielort sind wir deutlich im Vorteil.'
      : dTheir - dOur >= 1 ? `Am Spielort ist ${o} deutlich im Vorteil, besondere Vorsicht.` : undefined;
    items.push({
      kind: flag ? 'note' : 'info',
      text: `Spielort: ${isHome ? 'Zu Hause' : 'Auswärts'} stehen wir bei ${oT}:${oC} Toren in ${vA.games} Spielen (Ø ${fmt(oT / vA.games)} zu ${fmt(oC / vA.games)}). ${o} ${isHome ? 'auswärts' : 'zu Hause'}: ${tT}:${tC} in ${vB.games} Spielen (Ø ${fmt(tT / vB.games)} zu ${fmt(tC / vB.games)}).`,
      flag,
    });
  }

  const w = windows(A, B);
  items.push({
    kind: 'danger',
    text: `Gefahrenfenster ${INTERVALS[w.danger]}: ${o} trifft hier Ø ${fmt(B.for[w.danger] / gB)} pro Spiel, das sind ${sd(B.for[w.danger], tB)} seiner Tore, und wir kassieren hier Ø ${fmt(A.against[w.danger] / gA)}, das sind ${sd(A.against[w.danger], cA)} unserer Gegentore.`,
    flag: 'In dieser Phase besonders konzentriert verteidigen.',
  });
  items.push({
    kind: 'chance',
    text: `Chancenfenster ${INTERVALS[w.chance]}: Wir treffen hier Ø ${fmt(A.for[w.chance] / gA)} pro Spiel, das sind ${sd(A.for[w.chance], tA)} unserer Tore; ${o} kassiert hier Ø ${fmt(B.against[w.chance] / gB)}, das sind ${sd(B.against[w.chance], cB)} seiner Gegentore.`,
    flag: 'Hier gezielt Druck machen.',
  });

  const startFlag = pct(B.for[0], tB) >= 20 || pct(A.against[0], cA) >= 20;
  items.push({
    kind: startFlag ? 'note' : 'info',
    text: `Start (0–15): ${o} erzielt ${sd(B.for[0], tB)} seiner Tore in der ersten Viertelstunde, bei uns fallen ${sd(A.against[0], cA)} der Gegentore dort.${startFlag ? '' : ' Kein ausgeprägter Kaltstart-Gegner.'}`,
    flag: startFlag ? 'Von der ersten Minute an wach sein.' : undefined,
  });

  const end: string[] = [];
  if (pct(B.for[5], tB) >= 25) end.push(`${o} schlägt oft spät zu`);
  if (pct(A.against[5], cA) >= 25) end.push('wir bauen hinten raus ab');
  if (pct(B.against[5], cB) >= 25) end.push(`${o} bricht zum Ende ein, Durchhalten lohnt sich`);
  if (pct(A.for[5], tA) >= 25) end.push('wir kommen am Ende stark');
  items.push({
    kind: end.length ? 'note' : 'info',
    text: `Schlussphase (76–90): ${o} erzielt ${sd(B.for[5], tB)} seiner Tore und kassiert ${sd(B.against[5], cB)} seiner Gegentore dort; bei uns sind es ${sd(A.for[5], tA)} Tore und ${sd(A.against[5], cA)} Gegentore.`,
    flag: end.length ? `Auffällig: ${end.join(', ')}.` : undefined,
  });

  const nb1 = sum(B.for, H1) - sum(B.against, H1), nb2 = sum(B.for, H2) - sum(B.against, H2);
  const na1 = sum(A.for, H1) - sum(A.against, H1), na2 = sum(A.for, H2) - sum(A.against, H2);
  const hz: string[] = [];
  if (nb2 <= nb1 - 2) hz.push(`${o} lässt nach der Pause nach, Geduld und Tempo in der 2. Halbzeit`);
  if (nb2 >= nb1 + 2) hz.push(`${o} wird nach der Pause stärker, Frische und Wechsel einplanen`);
  if (na2 <= na1 - 2) hz.push('wir lassen nach der Pause nach, Konzentration halten');
  if (na2 >= na1 + 2) hz.push('wir sind nach der Pause stärker');
  items.push({
    kind: hz.length ? 'note' : 'info',
    text: `Halbzeiten (Differenz 1. HZ / 2. HZ): ${o} ${signed(nb1)} / ${signed(nb2)}, wir ${signed(na1)} / ${signed(na2)}.`,
    flag: hz.length ? `Auffällig: ${hz.join('; ')}.` : undefined,
  });
  return items;
}
