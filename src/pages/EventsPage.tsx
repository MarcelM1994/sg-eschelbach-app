import { useMemo, useState } from 'react';
import { CalendarX2, Loader2 } from 'lucide-react';
import { EventCard } from '../components/EventCard';
import { Segmented } from '../components/Segmented';
import type { ClubData } from '../hooks/useClubData';
import { isPast } from '../lib/time';
import type { Player } from '../lib/types';

type SquadFilter = 'ALL' | '1' | '2';
type TypeFilter = 'ALL' | 'MATCH' | 'TRAINING';
type TimeFilter = 'UPCOMING' | 'PAST';

interface Props {
  data: ClubData;
  currentPlayer: Player | null;
  isAdmin: boolean;
  onNeedPlayer: () => void;
  /** z. B. Hinweis auf offene Strafen */
  banner?: React.ReactNode;
}

export function EventsPage({ data, currentPlayer, isAdmin, onNeedPlayer, banner }: Props) {
  const [squad, setSquad] = useState<SquadFilter>(() => (localStorage.getItem('sge-filter-squad') as SquadFilter) || 'ALL');
  const [type, setType] = useState<TypeFilter>('ALL');
  const [time, setTime] = useState<TimeFilter>('UPCOMING');

  const updateSquad = (v: SquadFilter) => {
    setSquad(v);
    localStorage.setItem('sge-filter-squad', v);
  };

  const list = useMemo(() => {
    const filtered = data.events.filter((e) => {
      if (squad !== 'ALL') {
        const s = squad === '1' ? '1. Mannschaft' : '2. Mannschaft';
        if (e.squad !== s && e.squad !== 'BOTH') return false;
      }
      if (type !== 'ALL' && e.event_type !== type) return false;
      const past = isPast(e.starts_at) || e.match_status === 'FINISHED';
      return time === 'PAST' ? past : !past;
    });
    return time === 'PAST' ? filtered.reverse() : filtered;
  }, [data.events, squad, type, time]);

  async function onRespond(eventId: string, status: Parameters<ClubData['setAttendance']>[2], reason: string | null) {
    if (!currentPlayer) return onNeedPlayer();
    await data.setAttendance(eventId, currentPlayer.id, status, reason);
  }

  // Für die nächste Termin-Karte die Kaderübersicht direkt aufklappen
  const firstUpcomingId = time === 'UPCOMING' ? list[0]?.id : undefined;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-4">
      <div className="sticky top-[calc(60px+env(safe-area-inset-top))] z-20 -mx-4 mb-4 space-y-2 bg-slate-100/95 px-4 pb-3 pt-1 backdrop-blur">
        <Segmented
          ariaLabel="Mannschaft"
          value={squad}
          onChange={updateSquad}
          options={[
            { value: 'ALL', label: 'Alle' },
            { value: '1', label: '1. Mannschaft' },
            { value: '2', label: '2. Mannschaft' },
          ]}
        />
        <div className="flex gap-2">
          <Segmented
            ariaLabel="Terminart"
            value={type}
            onChange={setType}
            options={[
              { value: 'ALL', label: 'Alle' },
              { value: 'MATCH', label: 'Spiele' },
              { value: 'TRAINING', label: 'Trainings' },
            ]}
          />
          <div className="shrink-0">
            <Segmented
              ariaLabel="Zeitraum"
              value={time}
              onChange={setTime}
              options={[
                { value: 'UPCOMING', label: 'Kommend' },
                { value: 'PAST', label: 'Vorbei' },
              ]}
            />
          </div>
        </div>
      </div>

      {banner}

      {!currentPlayer && !data.loading && (
        <button
          onClick={onNeedPlayer}
          className="mb-4 w-full rounded-2xl border-2 border-dashed border-club-500/40 bg-club-50 p-4 text-left"
        >
          <div className="font-semibold text-club-700">👋 Wer bist du?</div>
          <div className="text-sm text-slate-600">Wähle einmal deinen Namen, dann kannst du mit einem Klick zu- oder absagen.</div>
        </button>
      )}

      {data.error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Daten konnten nicht geladen werden: {data.error}
        </div>
      )}

      {data.loading ? (
        <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-slate-500">
          <CalendarX2 size={36} />
          <p>Keine Termine für diese Auswahl.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((e) => (
            <EventCard
              key={e.id}
              event={e}
              players={data.players}
              attendances={data.attendances}
              currentPlayer={currentPlayer}
              isAdmin={isAdmin}
              onRespond={onRespond}
              onAdminSet={isAdmin ? (e, p, s, r) => data.setAttendance(e, p, s, r, true) : undefined}
              onNeedPlayer={onNeedPlayer}
              defaultExpanded={e.id === firstUpcomingId}
            />
          ))}
        </div>
      )}
    </div>
  );
}
