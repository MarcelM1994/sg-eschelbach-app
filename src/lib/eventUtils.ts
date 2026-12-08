import { config } from '../config';
import type { Attendance, ClubEvent, Player } from './types';

export function mapsUrl(location: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
}

/** Spieler, die für einen Termin erwartet werden (aktive Spieler der betroffenen Mannschaft). */
export function expectedPlayers(event: ClubEvent, players: Player[]): Player[] {
  return players.filter(
    (p) => p.is_active && (event.squad === 'BOTH' || p.squads.includes(event.squad)),
  );
}

export interface Roster {
  yes: { player: Player; att: Attendance }[];
  maybe: { player: Player; att: Attendance }[];
  no: { player: Player; att: Attendance }[];
  open: Player[];
  /** Zusagen ohne Staff */
  yesPlayers: number;
  yesGK: number;
  yesField: number;
  yesStaff: number;
}

const roleOrder = { GK: 0, DEF: 1, MID: 2, FWD: 3, STAFF: 4 } as const;
const byRoleThenName = (a: Player, b: Player) =>
  roleOrder[a.role] - roleOrder[b.role] || a.name.localeCompare(b.name, 'de');

export function buildRoster(event: ClubEvent, players: Player[], attendances: Attendance[]): Roster {
  const expected = expectedPlayers(event, players);
  const byPlayer = new Map(attendances.filter((a) => a.event_id === event.id).map((a) => [a.player_id, a]));
  const playerById = new Map(players.map((p) => [p.id, p]));

  const roster: Roster = { yes: [], maybe: [], no: [], open: [], yesPlayers: 0, yesGK: 0, yesField: 0, yesStaff: 0 };

  // Rückmeldungen auch von Spielern berücksichtigen, die nicht (mehr) erwartet werden (z. B. Aushilfe aus der anderen Mannschaft)
  for (const att of byPlayer.values()) {
    const player = playerById.get(att.player_id);
    if (!player) continue;
    const bucket = att.status === 'YES' ? roster.yes : att.status === 'MAYBE' ? roster.maybe : roster.no;
    bucket.push({ player, att });
  }
  for (const p of expected) if (!byPlayer.has(p.id)) roster.open.push(p);

  const sortEntries = (x: { player: Player }, y: { player: Player }) => byRoleThenName(x.player, y.player);
  roster.yes.sort(sortEntries);
  roster.maybe.sort(sortEntries);
  roster.no.sort(sortEntries);
  roster.open.sort(byRoleThenName);

  for (const { player } of roster.yes) {
    if (player.role === 'STAFF') roster.yesStaff++;
    else if (player.role === 'GK') roster.yesGK++;
    else roster.yesField++;
  }
  roster.yesPlayers = roster.yesGK + roster.yesField;
  return roster;
}

export function eventHeadline(e: ClubEvent): string {
  if (e.event_type === 'MATCH' && e.opponent) {
    return e.is_home === false
      ? `${e.opponent} – ${config.clubShortName}`
      : `${config.clubShortName} – ${e.opponent}`;
  }
  return e.title;
}

export function squadLabel(squad: ClubEvent['squad']): string {
  return squad === 'BOTH' ? '1. + 2. Mannschaft' : squad;
}

/** Ergebnis aus Sicht der SG: 'W' | 'D' | 'L' */
export function matchOutcome(e: ClubEvent): 'W' | 'D' | 'L' | null {
  if (e.home_score == null || e.away_score == null || e.is_home == null) return null;
  const own = e.is_home ? e.home_score : e.away_score;
  const opp = e.is_home ? e.away_score : e.home_score;
  return own > opp ? 'W' : own === opp ? 'D' : 'L';
}
