import { config } from '../config';
import { matchOutcome, squadLabel } from './eventUtils';
import { formatDayMonth, formatTime, formatWeekdayLong } from './time';
import type { ClubEvent, PostType } from './types';

export interface CaptionSuggestion {
  caption: string;
  hashtags: string;
  source: 'template' | 'claude';
}

function slug(s: string) {
  return s
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
    .replace(/[^A-Za-z0-9]/g, '');
}

/** Leere Zeilen entfernen, aber einzelne Absätze behalten */
function compact(lines: string[]): string {
  return lines.filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== '')).join('\n').trim();
}

export function buildHashtags(event: ClubEvent | null): string {
  const tags = new Set(config.defaultHashtags.split(/\s+/).filter(Boolean));
  if (event?.competition) tags.add(`#${slug(event.competition)}`);
  if (event?.opponent) tags.add(`#${slug(event.opponent)}`);
  if (event?.squad === '2. Mannschaft') tags.add('#Reserve');
  return [...tags].join(' ');
}

/** Lokaler Vorlagen-Generator (Fallback, wenn die Claude-API nicht konfiguriert ist). */
export function templateCaption(event: ClubEvent | null, type: PostType): CaptionSuggestion {
  if (!event || type === 'CUSTOM') {
    return { caption: `Neuigkeiten von der ${config.clubName}! 💙⚽`, hashtags: buildHashtags(event), source: 'template' };
  }
  const team = squadLabel(event.squad);
  const opp = event.opponent ?? 'Gegner';
  if (type === 'MATCHDAY') {
    const when = `${formatWeekdayLong(event.starts_at)}, ${formatDayMonth(event.starts_at)}`;
    const lines = [
      `⚽ MATCHDAY – ${team}!`,
      '',
      event.is_home
        ? `Am ${when} empfangen wir ${opp} auf unserem Platz.`
        : `Am ${when} sind wir zu Gast bei ${opp}.`,
      `🕒 Anstoß: ${formatTime(event.starts_at)} Uhr`,
      event.location ? `📍 ${event.location}` : '',
      event.competition ? `🏆 ${event.competition}` : '',
      '',
      event.is_home ? 'Kommt vorbei und unterstützt die Jungs! 💙' : 'Begleitet uns und macht die Auswärtsfahrt zum Heimspiel! 💙',
    ];
    return { caption: compact(lines), hashtags: buildHashtags(event), source: 'template' };
  }

  // RESULT
  const outcome = matchOutcome(event);
  const score = `${event.home_score ?? '-'}:${event.away_score ?? '-'}`;
  const head = outcome === 'W' ? '✅ SIEG!' : outcome === 'L' ? '❌ Niederlage' : outcome === 'D' ? '🤝 Unentschieden' : '📣 Endstand';
  const body =
    outcome === 'W' ? `Starke Leistung der ${team}! Drei Punkte bleiben bei uns. 💪`
    : outcome === 'L' ? `Heute hat es leider nicht gereicht. Mund abwischen – nächste Woche greifen wir wieder an! 💪`
    : outcome === 'D' ? `Ein Punkt für die ${team}. Weiter geht's!`
    : '';
  const match = event.is_home ? `${config.clubShortName} ${score} ${opp}` : `${opp} ${score} ${config.clubShortName}`;
  return {
    caption: compact([`${head} ${team}`, '', match, event.competition ? `🏆 ${event.competition}` : '', '', body]),
    hashtags: buildHashtags(event),
    source: 'template',
  };
}

/** Fragt /api/generate-caption (Claude). Fällt bei Fehler/fehlender Konfiguration auf die Vorlage zurück. */
export async function suggestCaption(event: ClubEvent | null, type: PostType, adminPin: string): Promise<CaptionSuggestion> {
  const fallback = templateCaption(event, type);
  try {
    const res = await fetch('/api/generate-caption', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': adminPin },
      body: JSON.stringify({ postType: type, event, clubName: config.clubName }),
    });
    if (!res.ok) return fallback;
    const json = (await res.json()) as { caption?: string; hashtags?: string; source?: string };
    if (!json.caption || json.source !== 'claude') return fallback;
    return { caption: json.caption, hashtags: json.hashtags || fallback.hashtags, source: 'claude' };
  } catch {
    return fallback;
  }
}
