/**
 * GET /api/calendar?team=1|2&trainings=0|1 – Kalender-Abo (iCal/ICS) für iPhone, Google, Outlook.
 * Enthält nur Termindaten (keine personenbezogenen Daten).
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { rest } from './_lib/rest.js';

interface Ev {
  id: string; title: string; event_type: string; squad: string; competition: string | null; starts_at: string;
  meet_at: string | null; location: string | null; opponent: string | null; is_home: boolean | null;
  home_score: number | null; away_score: number | null; match_status: string;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const timeBerlin = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/** Zeilen nach RFC 5545 auf 75 Bytes falten */
function fold(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch, 'utf8') > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = '';
    }
    cur += ch;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const team = req.query.team === '1' ? '1. Mannschaft' : req.query.team === '2' ? '2. Mannschaft' : null;
  const withTrainings = req.query.trainings !== '0';
  try {
    let q = `events?select=*&starts_at=gte.${new Date(Date.now() - 90 * 86400000).toISOString()}&order=starts_at`;
    if (team) q += `&squad=in.(BOTH,${encodeURIComponent(`"${team}"`)})`;
    if (!withTrainings) q += '&event_type=eq.MATCH';
    const events = await rest<Ev[]>(q);
    const name = `SG 2000 Eschelbach${team ? ` – ${team}` : ''}${withTrainings ? '' : ' (Spiele)'}`;
    const now = stamp(new Date().toISOString());
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SG 2000 Eschelbach//Vereins-App//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Europe/Berlin', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    ];
    for (const e of events) {
      const start = new Date(e.starts_at);
      const end = new Date(start.getTime() + (e.event_type === 'MATCH' ? 120 : 90) * 60000);
      const own = e.squad === '2. Mannschaft' ? 'SG 2000 Eschelbach II' : 'SG 2000 Eschelbach';
      let summary = e.event_type === 'MATCH' && e.opponent ? (e.is_home ? `${own} – ${e.opponent}` : `${e.opponent} – ${own}`) : e.title;
      if (e.match_status === 'FINISHED' && e.home_score != null) summary += ` (${e.home_score}:${e.away_score})`;
      if (e.match_status === 'CANCELED') summary = `ABGESAGT: ${summary}`;
      const desc = [
        e.event_type === 'TRAINING' ? `Training ${e.squad === 'BOTH' ? '1. + 2. Mannschaft' : e.squad}` : e.squad,
        e.competition,
        e.meet_at ? `Treffpunkt: ${timeBerlin(e.meet_at)} Uhr` : null,
        'Zu-/Absage in der Team-App',
      ].filter(Boolean).join('\n');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${e.id}@sg2000-teamplaner`,
        `DTSTAMP:${now}`,
        `DTSTART:${stamp(start.toISOString())}`,
        `DTEND:${stamp(end.toISOString())}`,
        `SUMMARY:${esc(summary)}`,
        `DESCRIPTION:${esc(desc)}`,
        ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
        `STATUS:${e.match_status === 'CANCELED' ? 'CANCELLED' : 'CONFIRMED'}`,
        ...(e.meet_at && e.match_status !== 'CANCELED'
          ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`Treffpunkt ${timeBerlin(e.meet_at)} Uhr`)}`,
             `TRIGGER;VALUE=DATE-TIME:${stamp(new Date(new Date(e.meet_at).getTime() - 60 * 60000).toISOString())}`, 'END:VALARM']
          : []),
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="sg2000.ics"');
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');
    return res.status(200).send(lines.map(fold).join('\r\n') + '\r\n');
  } catch (err) {
    return res.status(500).send(err instanceof Error ? err.message : String(err));
  }
}
