import { todayBerlin } from './time';
import type { Player } from './types';

/** Tage bis zum nächsten Geburtstag (0 = heute) */
export function daysUntilBirthday(birthday: string, today = todayBerlin()): number {
  const [ty, tm, td] = today.split('-').map(Number);
  const [, bm, bd] = birthday.split('-').map(Number);
  const t = Date.UTC(ty, tm - 1, td);
  let next = Date.UTC(ty, bm - 1, bd);
  if (next < t) next = Date.UTC(ty + 1, bm - 1, bd);
  return Math.round((next - t) / 86400000);
}

/** Alter, das am nächsten Geburtstag erreicht wird */
export function ageOnNextBirthday(birthday: string, today = todayBerlin()): number {
  const ty = Number(today.slice(0, 4));
  const nextYear = today.slice(5) > birthday.slice(5) ? ty + 1 : ty;
  return nextYear - Number(birthday.slice(0, 4));
}

export function formatBirthday(p: Pick<Player, 'birthday' | 'show_birth_year'>): string {
  if (!p.birthday) return '';
  const [y, m, d] = p.birthday.split('-');
  return p.show_birth_year ? `${d}.${m}.${y}` : `${d}.${m}.`;
}

/** Spieler mit Geburtstag in den nächsten `days` Tagen, sortiert */
export function upcomingBirthdays(players: Player[], days = 7) {
  return players
    .filter((p) => p.is_active && p.birthday && p.profile_consent_at)
    .map((p) => ({ p, inDays: daysUntilBirthday(p.birthday!) }))
    .filter((x) => x.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays);
}
