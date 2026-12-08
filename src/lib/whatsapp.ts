import { buildRoster, eventHeadline, mapsUrl, squadLabel } from './eventUtils';
import { formatDate, formatTime, formatWeekday } from './time';
import type { Attendance, ClubEvent, Player } from './types';
import { STATUS_LABELS } from './types';

/** Baut einen WhatsApp-tauglichen Text (mit *fett*) für einen Termin. */
export function buildWhatsAppText(event: ClubEvent, players: Player[], attendances: Attendance[]): string {
  const r = buildRoster(event, players, attendances);
  const lines: string[] = [];
  const icon = event.event_type === 'MATCH' ? '⚽' : event.event_type === 'TRAINING' ? '🏃' : '📌';

  lines.push(`${icon} *${eventHeadline(event)}*`);
  lines.push(`👥 ${squadLabel(event.squad)}${event.competition ? ` · 🏆 ${event.competition}` : ''}`);
  if (event.event_type === 'MATCH' && event.is_home != null) lines.push(event.is_home ? '🏠 Heimspiel' : '🚌 Auswärtsspiel');
  lines.push(
    `📅 ${formatWeekday(event.starts_at)}, ${formatDate(event.starts_at)} · ${event.event_type === 'MATCH' ? 'Anstoß' : 'Beginn'} ${formatTime(event.starts_at)} Uhr`,
  );
  if (event.meet_at) lines.push(`⏰ Treffpunkt ${formatTime(event.meet_at)} Uhr`);
  if (event.location) {
    lines.push(`📍 ${event.location}`);
    lines.push(`🗺️ ${mapsUrl(event.location)}`);
  }
  if (event.match_status !== 'SCHEDULED') lines.push(`ℹ️ Status: ${STATUS_LABELS[event.match_status]}`);
  if (event.match_status === 'FINISHED' && event.home_score != null && event.away_score != null) {
    lines.push(`🔢 Ergebnis: ${event.home_score} : ${event.away_score}`);
  }

  lines.push('');
  lines.push(`✅ *Zusagen: ${r.yesPlayers}* (🧤 ${r.yesGK} TW · 🏃 ${r.yesField} Feld)`);
  let n = 1;
  for (const { player } of r.yes) {
    if (player.role === 'GK') lines.push(`🧤 ${player.name} (TW)`);
  }
  for (const { player } of r.yes) {
    if (player.role !== 'GK' && player.role !== 'STAFF') lines.push(`${n++}. ${player.name}`);
  }
  for (const { player } of r.yes) {
    if (player.role === 'STAFF') lines.push(`📋 ${player.name}`);
  }

  if (r.maybe.length) {
    lines.push('');
    lines.push(`❓ *Unsicher: ${r.maybe.length}*`);
    for (const { player, att } of r.maybe) {
      lines.push(`- ${player.name}${player.role === 'GK' ? ' (TW)' : ''}${att.reason ? ` – ${att.reason}` : ''}`);
    }
  }

  if (r.no.length) {
    lines.push('');
    lines.push(`❌ *Absagen: ${r.no.length}*`);
    for (const { player, att } of r.no) {
      lines.push(`- ${player.name}${player.role === 'GK' ? ' (TW)' : ''}${att.reason ? ` – ${att.reason}` : ''}`);
    }
  }

  if (r.open.length) {
    lines.push('');
    lines.push(`⏳ *Noch keine Rückmeldung: ${r.open.length}*`);
    lines.push(r.open.map((p) => p.name + (p.role === 'GK' ? ' (TW)' : '')).join(', '));
  }

  return lines.join('\n');
}

export async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback für ältere Browser / http
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}
