// Beispieldaten für den Demo-Modus (ohne Supabase). Entspricht inhaltlich supabase/seed.sql.
import { config } from '../config';
import { addDays, berlinToIso, todayBerlin, weekdayOf } from '../lib/time';
import type { Attendance, ClubEvent, Player, PlayerRole, Squad, SocialPost } from '../lib/types';

const uid = () => crypto.randomUUID();
const now = new Date().toISOString();

const P = (name: string, role: PlayerRole, squads: Squad[]): Player => ({
  id: uid(), name, role, squads, is_active: true, created_at: now,
});

const S1: Squad[] = ['1. Mannschaft'];
const S2: Squad[] = ['2. Mannschaft'];
const BOTH: Squad[] = ['1. Mannschaft', '2. Mannschaft'];

function at(dateStr: string, hh: number, mm: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return berlinToIso(y, m, d, hh, mm);
}

// einfacher deterministischer Hash für reproduzierbare Demo-Rückmeldungen
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function createDemoData() {
  const players: Player[] = [
    P('Jonas Keller', 'GK', S1), P('Tim Brandt', 'FIELD', S1), P('Lukas Weber', 'FIELD', S1),
    P('Felix Hartmann', 'FIELD', S1), P('Niklas Schuster', 'FIELD', S1), P('David Lang', 'FIELD', S1),
    P('Marco Seitz', 'FIELD', S1), P('Kevin Roth', 'FIELD', S1), P('Simon Wolf', 'FIELD', S1),
    P('Jannik Frey', 'FIELD', S1), P('Dominik Bauer', 'FIELD', S1),
    P('Patrick Engel', 'GK', BOTH), P('Florian Maier', 'FIELD', BOTH), P('Sebastian Kraus', 'FIELD', BOTH),
    P('Moritz Becker', 'FIELD', BOTH),
    P('Andreas Vogt', 'GK', S2), P('Christian Huber', 'FIELD', S2), P('Daniel Fuchs', 'FIELD', S2),
    P('Benjamin Schäfer', 'FIELD', S2), P('Manuel Ziegler', 'FIELD', S2), P('Philipp Graf', 'FIELD', S2),
    P('Tobias Kern', 'FIELD', S2), P('Stefan Haas', 'FIELD', S2), P('Marcel Ott', 'FIELD', S2),
    P('Trainer Thomas Brenner', 'STAFF', S1), P('Trainer Uwe Kling', 'STAFF', S2),
  ];

  const today = todayBerlin();
  const wd = weekdayOf(today); // 0 = So
  const monday = addDays(today, -((wd + 6) % 7));
  const events: ClubEvent[] = [];

  const base = (): Omit<ClubEvent, 'title' | 'event_type' | 'squad' | 'starts_at'> => ({
    id: uid(), competition: null, meet_at: null, location: config.homeGround, opponent: null,
    is_home: null, home_score: null, away_score: null, match_status: 'SCHEDULED',
    external_source_id: null, created_at: now,
  });

  for (let w = -2; w <= 4; w++) {
    for (const offset of [1, 3]) {
      const d = addDays(monday, w * 7 + offset);
      events.push({
        ...base(), title: 'Training', event_type: 'TRAINING', squad: 'BOTH',
        starts_at: at(d, 19, 0), meet_at: at(d, 18, 45),
      });
    }
  }

  const games: [number, Squad, string, boolean, string, number, number, number | null, number | null][] = [
    [-2, '1. Mannschaft', 'FC Musterbach', true, 'Kreisliga', 15, 0, 3, 1],
    [-2, '2. Mannschaft', 'FC Musterbach II', true, 'Kreisklasse A', 13, 0, 1, 1],
    [-1, '1. Mannschaft', 'TSV Beispielhausen', false, 'Kreisliga', 14, 30, 0, 2],
    [-1, '2. Mannschaft', 'TSV Beispielhausen II', false, 'Kreisklasse A', 12, 45, 2, 4],
    [0, '1. Mannschaft', 'SV Waldstetten', true, 'Kreisliga', 15, 0, null, null],
    [0, '2. Mannschaft', 'SV Waldstetten II', true, 'Kreisklasse A', 13, 0, null, null],
    [1, '1. Mannschaft', 'VfB Talheim', false, 'Kreispokal', 14, 30, null, null],
    [1, '2. Mannschaft', 'SpVgg Bergfeld II', true, 'Kreisklasse A', 13, 0, null, null],
    [2, '1. Mannschaft', 'FV Lindenau', true, 'Kreisliga', 15, 0, null, null],
    [3, '2. Mannschaft', 'TSG Kirchberg II', false, 'Kreisklasse A', 12, 45, null, null],
  ];
  for (const [w, squad, opp, home, comp, hh, mm, own, other] of games) {
    const d = addDays(monday, w * 7 + 6);
    const starts = at(d, hh, mm);
    const finished = own != null;
    events.push({
      ...base(),
      title: home ? `${config.clubShortName} – ${opp}` : `${opp} – ${config.clubShortName}`,
      event_type: 'MATCH', squad, competition: comp, starts_at: starts,
      meet_at: new Date(new Date(starts).getTime() - 60 * 60000).toISOString(),
      location: home ? config.homeGround : `Sportplatz ${opp.replace(/^(FC|TSV|SV|VfB|FV|SpVgg|TSG) | II$/g, '')}`,
      opponent: opp, is_home: home,
      home_score: finished ? (home ? own : other) : null,
      away_score: finished ? (home ? other : own) : null,
      match_status: finished ? 'FINISHED' : 'SCHEDULED',
    });
  }
  events.sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  const attendances: Attendance[] = [];
  const reasons = ['Arbeit', 'Urlaub', 'Verletzt (Knie)', 'Familienfeier'];
  const from = Date.now() - 86400000;
  const to = Date.now() + 8 * 86400000;
  for (const e of events) {
    const t = new Date(e.starts_at).getTime();
    if (t < from || t > to) continue;
    for (const p of players) {
      if (p.role === 'STAFF' || !(e.squad === 'BOTH' || p.squads.includes(e.squad))) continue;
      if (hash(p.name) % 4 === 0) continue;
      const r = hash(p.name + e.starts_at) % 10;
      const status = r < 6 ? 'YES' : r < 8 ? 'MAYBE' : 'NO';
      attendances.push({
        id: uid(), event_id: e.id, player_id: p.id, status,
        reason: status === 'NO' ? reasons[hash(p.name) % reasons.length] : null,
        updated_at: now,
      });
    }
  }

  const socialPosts: SocialPost[] = [];
  return { players, events, attendances, socialPosts };
}
