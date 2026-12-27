import { useMemo, useState } from 'react';
import { CalendarDays, Cake, ChevronRight, Clock, Loader2, MapPin, Trophy, Users } from 'lucide-react';
import { config } from '../config';
import { Avatar } from '../components/Avatar';
import { EventCard } from '../components/EventCard';
import { NotificationsCard } from '../components/NotificationsCard';
import { InstallCard } from '../components/InstallCard';
import { InstagramSection } from '../components/InstagramSection';
import type { ClubData } from '../hooks/useClubData';
import { findRow, type LeagueTable } from '../hooks/useTables';
import { LeagueTableView } from './TablesPage';
import { ageOnNextBirthday, upcomingBirthdays } from '../lib/birthday';
import { buildRoster, mapsUrl, matchOutcome } from '../lib/eventUtils';
import { formatDate, formatDayMonth, formatTime, formatWeekdayLong, isPast, relativeDayLabel } from '../lib/time';
import type { ClubEvent, Player, Squad } from '../lib/types';
import { SQUADS } from '../lib/types';

interface Props {
  data: ClubData;
  tables: LeagueTable[] | null;
  currentPlayer: Player | null;
  isAdmin: boolean;
  onNeedPlayer: () => void;
  banner?: React.ReactNode;
  /** Instagram-Name ohne @ (Trainer-Bereich → Setup) */
  instagram?: string;
}

const ownName = (s: Squad) => (s === '2. Mannschaft' ? `${config.clubShortName} II` : config.clubShortName);

function countdown(iso: string): string {
  const rel = relativeDayLabel(iso);
  if (rel) return rel;
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
  return days > 0 ? `in ${days} Tagen` : '';
}

export function HomePage({ data, tables, currentPlayer, isAdmin, onNeedPlayer, banner, instagram }: Props) {
  const perSquad = useMemo(
    () =>
      SQUADS.map((squad) => {
        const matches = data.events.filter((e) => e.event_type === 'MATCH' && e.squad === squad && e.match_status !== 'CANCELED');
        const next = matches.find((e) => !isPast(e.starts_at) && e.match_status !== 'FINISHED');
        const last = [...matches].reverse().find((e) => e.match_status === 'FINISHED' && e.home_score != null);
        return { squad, next, last, table: tables?.find((t) => t.squad === squad) };
      }),
    [data.events, tables],
  );

  const myNext = useMemo(() => {
    if (!currentPlayer) return undefined;
    return data.events.find(
      (e) => !isPast(e.starts_at) && e.match_status !== 'CANCELED' &&
        (e.squad === 'BOTH' || currentPlayer.squads.includes(e.squad)),
    );
  }, [data.events, currentPlayer]);

  const birthdays = useMemo(() => upcomingBirthdays(data.players, 7), [data.players]);

  if (data.loading) return <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      {banner}
      <InstallCard />
      <NotificationsCard player={currentPlayer} compact />

      <div className="space-y-3">
        {perSquad.map(({ squad, next, last, table }) =>
          next ? (
            <NextMatch key={squad} event={next} squad={squad} last={last} table={table} data={data} />
          ) : (
            <div key={squad} className="card text-sm text-slate-500">
              <b className="text-slate-700">{squad}:</b> aktuell kein Spiel geplant.
              {last && <> Letztes Spiel: <LastResult e={last} /></>}
            </div>
          ),
        )}
      </div>

      <InstagramSection username={instagram} />

      {birthdays.length > 0 && (
        <section className="card mt-4">
          <h2 className="mb-2 flex items-center gap-2 font-bold"><Cake size={18} className="text-club-600" /> Geburtstage</h2>
          <ul className="space-y-2">
            {birthdays.map(({ p, inDays }) => (
              <li key={p.id} className="flex items-center gap-3 text-sm">
                <Avatar player={p} size={36} />
                <span className="flex-1 font-medium">{p.name}</span>
                <span className={inDays === 0 ? 'font-bold text-club-600' : 'text-slate-500'}>
                  {inDays === 0 ? '🎉 heute' : inDays === 1 ? 'morgen' : `in ${inDays} Tagen`}
                  {p.show_birth_year && ` · wird ${ageOnNextBirthday(p.birthday!)}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-2 flex items-center gap-2 font-bold"><CalendarDays size={18} className="text-club-600" /> Dein nächster Termin</h2>
        {!currentPlayer ? (
          <button onClick={onNeedPlayer} className="w-full rounded-2xl border-2 border-dashed border-club-500/40 bg-club-50 p-4 text-left">
            <div className="font-semibold text-club-700">👋 Wer bist du?</div>
            <div className="text-sm text-slate-600">Wähle einmal deinen Namen, dann kannst du hier direkt zu- oder absagen.</div>
          </button>
        ) : myNext ? (
          <EventCard
            event={myNext}
            players={data.players}
            attendances={data.attendances}
            currentPlayer={currentPlayer}
            isAdmin={isAdmin}
            onRespond={(id, s, r) => data.setAttendance(id, currentPlayer.id, s, r)}
            onAdminSet={isAdmin ? (e, p, s, r) => data.setAttendance(e, p, s, r, true) : undefined}
            onNeedPlayer={onNeedPlayer}
          />
        ) : (
          <p className="text-sm text-slate-500">Keine anstehenden Termine.</p>
        )}
        <a href="#/termine" className="mt-2 flex items-center justify-end gap-1 text-sm font-medium text-club-600">
          Alle Termine <ChevronRight size={16} />
        </a>
      </section>

      {perSquad.some((s) => s.table) && (
        <section className="mt-4 space-y-4">
          {perSquad.map(({ squad, table }) =>
            table ? (
              <div key={squad}>
                <h2 className="mb-2 flex items-center gap-2 font-bold"><Trophy size={18} className="text-club-600" /> {squad} · {table.league}</h2>
                <LeagueTableView table={table} around={2} />
              </div>
            ) : null,
          )}
          <a href="#/tabelle" className="flex items-center justify-end gap-1 text-sm font-medium text-club-600">
            Komplette Tabellen <ChevronRight size={16} />
          </a>
        </section>
      )}
    </div>
  );
}

function LastResult({ e }: { e: ClubEvent }) {
  const o = matchOutcome(e);
  return (
    <span>
      {e.is_home ? `${config.clubShortName} – ${e.opponent}` : `${e.opponent} – ${config.clubShortName}`}{' '}
      <b className={o === 'W' ? 'text-emerald-700' : o === 'L' ? 'text-red-700' : 'text-slate-700'}>
        {e.home_score}:{e.away_score}
      </b>
    </span>
  );
}

function NextMatch({ event, squad, last, table, data }: {
  event: ClubEvent; squad: Squad; last?: ClubEvent; table?: LeagueTable; data: ClubData;
}) {
  const roster = buildRoster(event, data.players, data.attendances);
  const ownRow = table?.rows.find((r) => r.own);
  const oppRow = findRow(table, event.opponent);
  const home = event.is_home !== false;
  const left = { name: home ? ownName(squad) : event.opponent ?? 'Gegner', rank: home ? ownRow?.rank : oppRow?.rank, own: home, logoId: home ? ownRow?.logoId : oppRow?.logoId };
  const right = { name: home ? event.opponent ?? 'Gegner' : ownName(squad), rank: home ? oppRow?.rank : ownRow?.rank, own: !home, logoId: home ? oppRow?.logoId : ownRow?.logoId };

  return (
    <article className="overflow-hidden rounded-2xl bg-gradient-to-br from-club-600 to-club-900 text-white shadow-md">
      <a href="#/termine" className="block p-4">
        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-white/80">
          <span>Nächstes Spiel · {squad}</span>
          <span className="rounded-full bg-white/20 px-2 py-0.5 normal-case">{countdown(event.starts_at)}</span>
        </div>
        {event.competition && <div className="mt-0.5 text-xs text-white/70">{event.competition}</div>}

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <Team {...left} />
          <div className="text-2xl font-black text-white/90">VS</div>
          <Team {...right} />
        </div>

        <div className="mt-4 space-y-1 rounded-xl bg-white/10 p-3 text-sm">
          <div className="flex items-center gap-2">
            <Clock size={15} className="shrink-0 text-white/70" />
            {formatWeekdayLong(event.starts_at)}, {formatDayMonth(event.starts_at)} · Anstoß {formatTime(event.starts_at)} Uhr
          </div>
          {event.meet_at && (
            <div className="flex items-center gap-2"><Users size={15} className="shrink-0 text-white/70" /> Treffpunkt {formatTime(event.meet_at)} Uhr</div>
          )}
          {event.location && (
            <div className="flex items-center gap-2"><MapPin size={15} className="shrink-0 text-white/70" /><span className="truncate">{event.location}</span></div>
          )}
        </div>
      </a>
      <div className="flex items-center justify-between gap-2 border-t border-white/15 px-4 py-2.5 text-sm">
        <span>
          ✅ <b>{roster.yesPlayers}</b> Zusagen <span className="text-white/70">({roster.yesGK} TW)</span> · {roster.open.length} offen
        </span>
        <span className="flex shrink-0 gap-1.5">
        <a href={`#/toranalyse${squad === '2. Mannschaft' ? '/2' : ''}`} className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white">
          Gegnercheck
        </a>
        {event.location && (
          <a href={mapsUrl(event.location)} target="_blank" rel="noreferrer" className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-club-700">
            Route
          </a>
        )}
        </span>
      </div>
      {last && (
        <div className="bg-black/15 px-4 py-2 text-xs text-white/80">
          Letztes Spiel ({formatDate(last.starts_at)}): {last.is_home ? `${ownName(squad)} – ${last.opponent}` : `${last.opponent} – ${ownName(squad)}`}{' '}
          <b className="text-white">{last.home_score}:{last.away_score}</b>
        </div>
      )}
    </article>
  );
}

function Team({ name, rank, own, logoId }: { name: string; rank?: number; own: boolean; logoId?: string | null }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <div className="min-w-0">
      {own || (logoId && !logoFailed) ? (
        <div className="mx-auto mb-1.5 flex h-14 w-14 items-center justify-center rounded-full bg-white p-1.5 shadow-sm">
          <img src={own ? '/icons/wappen.png' : `/api/image?logo=${logoId}&s=2`} alt="" className="h-full w-full object-contain" onError={() => setLogoFailed(true)} />
        </div>
      ) : (
        <div className={`mx-auto mb-1.5 flex h-14 w-14 items-center justify-center rounded-full text-sm font-black ${own ? 'bg-white text-club-700' : 'bg-white/20 text-white'}`}>
          {own ? '2000' : name.replace(/^(SV|TSV|FC|SG|SpG|VfB|VfL|FV|FVS|SC|TSG|SpVgg)\s+/i, '').slice(0, 2).toUpperCase()}
        </div>
      )}
      <div className="line-clamp-2 text-sm font-bold leading-tight">{name}</div>
      {rank != null && <div className="text-xs text-white/70">{rank}. Platz</div>}
    </div>
  );
}
