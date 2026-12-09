import { useMemo, useState } from 'react';
import {
  Check, ChevronDown, Clock, Copy, HelpCircle, MapPin, Shield, Trophy, Users, X, Dumbbell, CalendarClock, Navigation, Lock, Pencil,
} from 'lucide-react';
import { config } from '../config';
import { buildRoster, eventHeadline, mapsUrl, matchOutcome, squadLabel } from '../lib/eventUtils';
import { formatDayMonth, formatDeadline, formatTime, formatWeekday, isPast, relativeDayLabel, responseDeadline } from '../lib/time';
import { buildWhatsAppText, copyToClipboard } from '../lib/whatsapp';
import type { Attendance, AttendanceStatus, ClubEvent, Player } from '../lib/types';
import { STATUS_LABELS } from '../lib/types';
import { AbsenceDialog } from './AbsenceDialog';
import { AdminAttendanceDialog } from './AdminAttendanceDialog';
import { RosterView } from './RosterView';
import { useToast } from './Toast';

interface Props {
  event: ClubEvent;
  players: Player[];
  attendances: Attendance[];
  currentPlayer: Player | null;
  isAdmin: boolean;
  onRespond: (eventId: string, status: AttendanceStatus | null, reason: string | null) => Promise<void>;
  /** Trainer: Rückmeldung für beliebige Spieler setzen (auch nach Abstimmungsschluss) */
  onAdminSet?: (eventId: string, playerId: string, status: AttendanceStatus | null, reason: string | null) => Promise<void>;
  onNeedPlayer: () => void;
  defaultExpanded?: boolean;
}

export function EventCard({ event, players, attendances, currentPlayer, isAdmin, onRespond, onAdminSet, onNeedPlayer, defaultExpanded }: Props) {
  const toast = useToast();
  const [expanded, setExpanded] = useState(!!defaultExpanded);
  const [dialog, setDialog] = useState<'NO' | 'MAYBE' | null>(null);
  const [showAnyway, setShowAnyway] = useState(false);
  const [editPlayer, setEditPlayer] = useState<Player | null>(null);

  const roster = useMemo(() => buildRoster(event, players, attendances), [event, players, attendances]);
  const myAtt = currentPlayer
    ? attendances.find((a) => a.event_id === event.id && a.player_id === currentPlayer.id)
    : undefined;
  const isMatch = event.event_type === 'MATCH';
  const past = isPast(event.starts_at);
  const canceled = event.match_status === 'CANCELED';
  const finished = event.match_status === 'FINISHED' && event.home_score != null && event.away_score != null;
  const outcome = matchOutcome(event);
  const rel = relativeDayLabel(event.starts_at);
  const deadline = responseDeadline(event);
  const closed = deadline.getTime() <= Date.now();
  const locked = closed && !isAdmin;
  const isRelevantForMe =
    !currentPlayer || event.squad === 'BOTH' || currentPlayer.squads.includes(event.squad) || !!myAtt;

  async function respond(status: AttendanceStatus | null, reason: string | null = null) {
    try {
      await onRespond(event.id, status, reason);
    } catch (err) {
      toast(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  function click(status: AttendanceStatus) {
    if (!currentPlayer) return onNeedPlayer();
    if (locked) return toast('Abstimmung beendet – bitte beim Trainer melden', 'error');
    if (myAtt?.status === status && status === 'YES') return respond(null); // erneut tippen = zurücknehmen
    if (status === 'YES') return respond('YES');
    setDialog(status);
  }

  async function copyWhatsApp() {
    await copyToClipboard(buildWhatsAppText(event, players, attendances));
    toast('WhatsApp-Info kopiert');
  }

  const typeIcon = isMatch ? <Shield size={14} /> : event.event_type === 'TRAINING' ? <Dumbbell size={14} /> : <CalendarClock size={14} />;
  const typeLabel = isMatch ? 'Spiel' : event.event_type === 'TRAINING' ? 'Training' : 'Termin';

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
        canceled ? 'border-slate-200 opacity-70' : isMatch ? 'border-club-100' : 'border-slate-200'
      } ${past ? 'opacity-90' : ''}`}
    >
      <div className={`h-1 ${isMatch ? 'bg-club-600' : event.event_type === 'TRAINING' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      <div className="p-4">
        <div className="flex gap-3">
          {/* Datum */}
          <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-slate-50 py-1.5 text-center">
            <span className="text-[11px] font-semibold uppercase text-slate-500">{rel ?? formatWeekday(event.starts_at)}</span>
            <span className="text-lg font-bold leading-tight text-slate-900">{formatDayMonth(event.starts_at)}</span>
            <span className="text-xs font-medium text-slate-600">{formatTime(event.starts_at)}</span>
          </div>

          {/* Kopf */}
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className={`badge ${isMatch ? 'bg-club-100 text-club-700' : event.event_type === 'TRAINING' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                {typeIcon} {typeLabel}
              </span>
              <span className="badge bg-slate-100 text-slate-700">{squadLabel(event.squad)}</span>
              {isMatch && event.is_home != null && (
                <span className={`badge ${event.is_home ? 'bg-sky-100 text-sky-800' : 'bg-orange-100 text-orange-800'}`}>
                  {event.is_home ? 'Heim' : 'Auswärts'}
                </span>
              )}
              {event.match_status !== 'SCHEDULED' && event.match_status !== 'FINISHED' && (
                <span className={`badge ${event.match_status === 'LIVE' ? 'animate-pulse bg-red-600 text-white' : 'bg-slate-700 text-white'}`}>
                  {STATUS_LABELS[event.match_status]}
                </span>
              )}
            </div>
            <h3 className={`text-base font-semibold leading-snug text-slate-900 ${canceled ? 'line-through' : ''}`}>
              {eventHeadline(event)}
            </h3>
            {event.competition && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                <Trophy size={12} /> {event.competition}
              </p>
            )}
          </div>

          {/* Ergebnis */}
          {finished && (
            <div className="flex shrink-0 flex-col items-center justify-center">
              <div
                className={`rounded-xl px-2.5 py-1 text-xl font-extrabold tabular-nums ${
                  outcome === 'W' ? 'bg-emerald-600 text-white' : outcome === 'L' ? 'bg-red-600 text-white' : 'bg-slate-500 text-white'
                }`}
              >
                {event.home_score}:{event.away_score}
              </div>
              <span className="mt-0.5 text-[10px] font-semibold uppercase text-slate-500">
                {outcome === 'W' ? 'Sieg' : outcome === 'L' ? 'Niederlage' : 'Remis'}
              </span>
            </div>
          )}
        </div>

        {/* Zeiten & Ort */}
        <div className="mt-3 flex flex-col gap-1 text-sm text-slate-600">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <span className="flex items-center gap-1.5">
              <Clock size={14} className="text-slate-400" />
              {isMatch ? 'Anstoß' : 'Beginn'} {formatTime(event.starts_at)} Uhr
            </span>
            {event.meet_at && (
              <span className="flex items-center gap-1.5">
                <Users size={14} className="text-slate-400" /> Treffpunkt {formatTime(event.meet_at)} Uhr
              </span>
            )}
          </div>
          {event.location && (
            <a
              href={mapsUrl(event.location)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-club-600 hover:underline"
            >
              <MapPin size={14} className="shrink-0" />
              <span className="truncate">{event.location}</span>
              <Navigation size={12} className="shrink-0" />
            </a>
          )}
        </div>

        {/* Zähler */}
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 flex w-full items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-left text-sm hover:bg-slate-100"
          aria-expanded={expanded}
        >
          <span className="flex items-center gap-1 font-semibold text-emerald-700">
            <Check size={16} /> {roster.yesPlayers}
          </span>
          <span className="text-xs text-slate-500">
            ({roster.yesGK} TW · {roster.yesField} Feld)
          </span>
          <span className="flex items-center gap-1 text-amber-700"><HelpCircle size={14} /> {roster.maybe.length}</span>
          <span className="flex items-center gap-1 text-red-700"><X size={14} /> {roster.no.length}</span>
          <span className="text-slate-500">· {roster.open.length} offen</span>
          <ChevronDown size={18} className={`ml-auto text-slate-400 transition ${expanded ? 'rotate-180' : ''}`} />
        </button>

        {expanded && (
          <div className="mt-3 rounded-xl border border-slate-100 p-3">
            {isAdmin && onAdminSet && (
              <p className="mb-2 flex items-center gap-1 text-xs text-slate-500">
                <Pencil size={12} /> Trainer: Namen antippen, um die Rückmeldung zu ändern.
              </p>
            )}
            <RosterView
              roster={roster}
              highlightId={currentPlayer?.id}
              onPlayerClick={isAdmin && onAdminSet && !canceled ? setEditPlayer : undefined}
            />
          </div>
        )}

        {/* Eigene Rückmeldung */}
        {!canceled && !past && !isRelevantForMe && !showAnyway && (
          <button onClick={() => setShowAnyway(true)} className="mt-2 text-xs text-slate-500 underline">
            Nicht deine Mannschaft – trotzdem als Aushilfe melden
          </button>
        )}

        {!canceled && !past && (isRelevantForMe || showAnyway) && (
          <div className="mt-3">
            <div className={`grid grid-cols-3 gap-2 ${locked ? 'pointer-events-none opacity-50' : ''}`}>
              <RespondButton active={myAtt?.status === 'YES'} onClick={() => click('YES')} color="emerald" icon={<Check size={18} />} label="Zusage" />
              <RespondButton active={myAtt?.status === 'MAYBE'} onClick={() => click('MAYBE')} color="amber" icon={<HelpCircle size={18} />} label="Unsicher" />
              <RespondButton active={myAtt?.status === 'NO'} onClick={() => click('NO')} color="red" icon={<X size={18} />} label="Absage" />
            </div>
            {closed ? (
              <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                <Lock size={12} /> Abstimmung beendet{isAdmin ? ' – als Trainer kannst du trotzdem ändern' : ' – Änderungen nur noch über den Trainer'}
              </p>
            ) : (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                <Clock size={12} /> Abstimmung bis {formatDeadline(deadline)}
              </p>
            )}
            {myAtt?.reason && (
              <p className="mt-1.5 text-xs text-slate-500">Dein Grund: {myAtt.reason}</p>
            )}
            {!currentPlayer && (
              <p className="mt-1.5 text-xs text-slate-500">Tippe auf einen Button und wähle deinen Namen.</p>
            )}
          </div>
        )}

        {isAdmin && (
          <button onClick={copyWhatsApp} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100">
            <Copy size={16} /> WhatsApp-Info kopieren
          </button>
        )}
      </div>

      {editPlayer && onAdminSet && (
        <AdminAttendanceDialog
          player={editPlayer}
          current={attendances.find((a) => a.event_id === event.id && a.player_id === editPlayer.id)}
          title={`${eventHeadline(event)} · ${formatWeekday(event.starts_at)} ${formatDayMonth(event.starts_at)}`}
          onClose={() => setEditPlayer(null)}
          onSave={async (status, reason) => {
            setEditPlayer(null);
            try {
              await onAdminSet(event.id, editPlayer.id, status, reason);
              toast(`Rückmeldung von ${editPlayer.name} geändert`);
            } catch (err) {
              toast(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
            }
          }}
        />
      )}

      {dialog && currentPlayer && (
        <AbsenceDialog
          mode={dialog}
          title={`${eventHeadline(event)} · ${formatWeekday(event.starts_at)} ${formatDayMonth(event.starts_at)}, ${formatTime(event.starts_at)} Uhr`}
          required={dialog === 'NO' && isMatch && config.requireReasonForMatchAbsence}
          initialReason={myAtt?.status === dialog ? myAtt.reason : ''}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => {
            const status = dialog;
            setDialog(null);
            void respond(status, reason);
          }}
        />
      )}
    </article>
  );
}

function RespondButton({
  active, onClick, color, icon, label,
}: { active: boolean; onClick: () => void; color: 'emerald' | 'amber' | 'red'; icon: React.ReactNode; label: string }) {
  const styles = {
    emerald: active ? 'bg-emerald-600 text-white border-emerald-600' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50',
    amber: active ? 'bg-amber-500 text-white border-amber-500' : 'border-amber-200 text-amber-700 hover:bg-amber-50',
    red: active ? 'bg-red-600 text-white border-red-600' : 'border-red-200 text-red-700 hover:bg-red-50',
  }[color];
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-sm font-semibold transition active:scale-[0.97] ${styles}`}
    >
      {icon} {label}
    </button>
  );
}
