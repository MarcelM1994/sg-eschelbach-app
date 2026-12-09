import { config } from '../config';

const TZ = config.timeZone;

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { timeZone: TZ, ...opts });

const weekdayShort = fmt({ weekday: 'short' });
const dateShort = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });
const timeShort = fmt({ hour: '2-digit', minute: '2-digit' });
const dayMonth = fmt({ day: '2-digit', month: '2-digit' });
const weekdayLong = fmt({ weekday: 'long' });
const dateLong = fmt({ day: 'numeric', month: 'long', year: 'numeric' });

export const formatWeekday = (iso: string) => weekdayShort.format(new Date(iso)).replace('.', '');
export const formatWeekdayLong = (iso: string) => weekdayLong.format(new Date(iso));
export const formatDate = (iso: string) => dateShort.format(new Date(iso));
export const formatDateLong = (iso: string) => dateLong.format(new Date(iso));
export const formatDayMonth = (iso: string) => dayMonth.format(new Date(iso));
export const formatTime = (iso: string) => timeShort.format(new Date(iso));

/** Zerlegt einen Zeitpunkt in Berliner Ortszeit-Komponenten. */
function berlinParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), m: get('month'), d: get('day'), h: get('hour'), min: get('minute'), s: get('second') };
}

/** Offset der Berliner Zeit zu UTC (in Minuten) für einen Zeitpunkt. */
function berlinOffsetMinutes(date: Date): number {
  const p = berlinParts(date);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** Berliner Ortszeit (Jahr, Monat 1-12, Tag, Std, Min) → ISO-String in UTC. Sommer-/Winterzeit-sicher. */
export function berlinToIso(y: number, m: number, d: number, h: number, min: number): string {
  const guess = Date.UTC(y, m - 1, d, h, min);
  let offset = berlinOffsetMinutes(new Date(guess));
  let ts = guess - offset * 60000;
  // zweiter Durchlauf für Tage mit Zeitumstellung
  offset = berlinOffsetMinutes(new Date(ts));
  ts = guess - offset * 60000;
  return new Date(ts).toISOString();
}

/** ISO → Wert für <input type="datetime-local"> in Berliner Zeit */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const p = berlinParts(new Date(iso));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

/** Wert aus <input type="datetime-local"> (Berliner Zeit) → ISO */
export function localInputToIso(value: string): string | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  return berlinToIso(+m[1], +m[2], +m[3], +m[4], +m[5]);
}

/** Heutiges Datum in Berliner Zeit als YYYY-MM-DD */
export function todayBerlin(): string {
  const p = berlinParts(new Date());
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** Wochentag (0=So … 6=Sa) eines YYYY-MM-DD-Datums */
export function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function isPast(iso: string, graceMinutes = 120): boolean {
  return new Date(iso).getTime() + graceMinutes * 60000 < Date.now();
}

export function relativeDayLabel(iso: string): string | null {
  const p = berlinParts(new Date(iso));
  const eventDay = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
  const today = todayBerlin();
  if (eventDay === today) return 'Heute';
  if (eventDay === addDays(today, 1)) return 'Morgen';
  if (eventDay === addDays(today, -1)) return 'Gestern';
  return null;
}

/**
 * Abstimmungsschluss für Spieler:
 *  - Training: 15:00 Uhr am Trainingstag
 *  - Spiel: 24 Stunden vor Anpfiff
 *  - sonstige Termine: Terminbeginn
 * Danach können nur noch Trainer Rückmeldungen ändern.
 */
export function responseDeadline(event: { event_type: string; starts_at: string }): Date {
  const start = new Date(event.starts_at);
  if (event.event_type === 'MATCH') return new Date(start.getTime() - 24 * 3600000);
  if (event.event_type === 'TRAINING') {
    const p = berlinParts(start);
    const cutoff = new Date(berlinToIso(p.y, p.m, p.d, 15, 0));
    return cutoff < start ? cutoff : start;
  }
  return start;
}

export const isResponseClosed = (event: { event_type: string; starts_at: string }) =>
  responseDeadline(event).getTime() <= Date.now();

/** "Mo 13.10., 15:00 Uhr" */
export function formatDeadline(d: Date): string {
  const iso = d.toISOString();
  return `${formatWeekday(iso)} ${formatDayMonth(iso)}, ${formatTime(iso)} Uhr`;
}
