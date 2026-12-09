/** Minimaler Supabase-REST-Zugriff für die Serverfunktionen. */
export function supabaseEnv() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase ist auf dem Server nicht konfiguriert');
  return { url: url.replace(/\/$/, ''), key };
}

export async function rest<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const { url, key } = supabaseEnv();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** YYYY-MM-DD und HH:MM in Berliner Zeit */
export function berlinParts(iso: string) {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` };
}

/** Berliner Ortszeit → Date */
export function berlinToDate(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const offset = (ts: number) => {
    const b = berlinParts(new Date(ts).toISOString());
    const [by, bm, bd] = b.date.split('-').map(Number);
    const [bh, bmi] = b.time.split(':').map(Number);
    return Date.UTC(by, bm - 1, bd, bh, bmi) - ts;
  };
  let ts = guess - offset(guess);
  ts = guess - offset(ts);
  return new Date(ts);
}

/** Abstimmungsschluss wie in der App: Training 15:00 am Trainingstag, Spiel 24 h vorher, sonst Beginn */
export function responseDeadline(e: { event_type: string; starts_at: string }): Date {
  const start = new Date(e.starts_at);
  if (e.event_type === 'MATCH') return new Date(start.getTime() - 24 * 3600000);
  if (e.event_type === 'TRAINING') {
    const cutoff = berlinToDate(berlinParts(e.starts_at).date, '15:00');
    return cutoff < start ? cutoff : start;
  }
  return start;
}

export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export function weekdayBerlin(iso: string) {
  const { date } = berlinParts(iso);
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
