import { useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Target } from 'lucide-react';
import { Segmented } from '../components/Segmented';
import { ClubLogo } from '../components/ClubLogo';
import { GoalBars, GoalLegend, scaleOf, type BarSeries } from '../components/GoalBars';
import { useGoalAnalysis } from '../hooks/useGoalAnalysis';
import {
  INTERVALS, findTeam, fmt, opponentCheck, pct, perGame, signed, sum, topIntervals, viewOf, windows,
  type CheckItem, type GoalAnalysis, type TeamGoals, type TeamView, type Venue,
} from '../lib/goals';
import type { ClubEvent, Squad } from '../lib/types';
import { formatDate, formatDayMonth, formatTime, formatWeekdayLong, isPast } from '../lib/time';
import { config } from '../config';

const C_DANGER = '#e06666', C_CHANCE = '#3fa66a';

const ownLabelOf = (squad: string) => (squad === '2. Mannschaft' ? `${config.clubShortName} II` : config.clubShortName);
/** Eigene Mannschaft immer als "SG 2000 Eschelbach" bzw. "SG 2000 Eschelbach II" anzeigen */
const nameOf = (t: TeamGoals, squad: string) => (t.own ? ownLabelOf(squad) : t.team);

export function GoalAnalysisPage({ events }: { events: ClubEvent[] }) {
  const [squad, setSquad] = useState<Squad>(() => (window.location.hash.includes('/2') ? '2. Mannschaft' : '1. Mannschaft'));
  const { data, error, loading } = useGoalAnalysis(squad);

  const nextMatch = useMemo(
    () => events.find((e) => e.event_type === 'MATCH' && e.squad === squad && e.match_status !== 'CANCELED' && e.match_status !== 'FINISHED' && !isPast(e.starts_at)),
    [events, squad],
  );

  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <div className="mb-4">
        <Segmented ariaLabel="Mannschaft" value={squad} onChange={setSquad} options={[
          { value: '1. Mannschaft', label: '1. Mannschaft' }, { value: '2. Mannschaft', label: '2. Mannschaft' },
        ]} />
      </div>
      <h1 className="flex items-center gap-2 text-lg font-bold"><Target size={20} className="text-club-600" /> Toranalyse</h1>
      <p className="mb-4 text-sm text-slate-500">
        Tore und Gegentore nach Spielminute, in 15-Minuten-Abschnitten{data ? ` · ${data.league}` : ''}
      </p>

      {!data ? (
        loading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-sm text-slate-400">
            <Loader2 className="animate-spin" />
            Spielberichte werden ausgewertet …
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Toranalyse konnte nicht geladen werden: {error}</div>
        )
      ) : (
        <Analysis key={squad} data={data} squad={squad} next={nextMatch} stale={!!error} loading={loading} />
      )}
    </div>
  );
}

function Analysis({ data, squad, next, stale, loading }: { data: GoalAnalysis; squad: Squad; next?: ClubEvent; stale: boolean; loading: boolean }) {
  const own = data.teams.find((t) => t.own) ?? data.teams[0];
  const opp = next ? findTeam(data, next.opponent) : undefined;

  return (
    <>
      {next && <NextMatchSection data={data} squad={squad} next={next} own={own} opp={opp} />}
      <Explorer data={data} squad={squad} own={own} initialOpp={opp && opp !== own ? opp.team : ''} />
      <AllTeams data={data} squad={squad} />
      <Totals data={data} squad={squad} />

      <details className="mt-6 text-xs text-slate-500">
        <summary className="cursor-pointer font-medium text-slate-700">Hinweise zu den Daten</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>Quelle: Spielberichte auf fussball.de, ausgewertet werden alle Ligaspiele der aktuellen Saison ({data.matchesCounted} von {data.matchesPlayed} gespielten Spielen).</li>
          <li>Minute 90 und die Nachspielzeit zählen zum Abschnitt 76–90, die Nachspielzeit der ersten Halbzeit zu 31–45.</li>
          <li>Eigentore zählen für das Team, dem sie gutgeschrieben werden.</li>
          <li>Heim und Auswärts richten sich nach der Ansetzung (Heimteam zuerst).</li>
          <li>Prozentwerte sind gerundet und ergeben deshalb nicht immer genau 100.</li>
          {data.incompleteReports > 0 && (
            <li>Bei {data.incompleteReports} {data.incompleteReports === 1 ? 'Spiel fehlen' : 'Spielen fehlen'} im Spielbericht Torminuten; diese Tore fehlen in der Auswertung.</li>
          )}
          <li>Platzierung laut Tabelle auf fussball.de. Stand {formatDate(data.fetchedAt)}, {formatTime(data.fetchedAt)} Uhr{stale && ' (offline – letzter bekannter Stand)'}{loading && ' · wird aktualisiert …'}.</li>
        </ul>
      </details>
    </>
  );
}

/* ---------------------------------------------------------------- Nächstes Spiel */

function NextMatchSection({ data, squad, next, own, opp }: { data: GoalAnalysis; squad: Squad; next: ClubEvent; own: TeamGoals; opp?: TeamGoals }) {
  const [mode, setMode] = useState<'all' | 'venue'>('all');
  const ownL = ownLabelOf(squad);
  const isHome = next.is_home !== false;
  const title = isHome ? `${ownL} – ${next.opponent ?? 'Gegner'}` : `${next.opponent ?? 'Gegner'} – ${ownL}`;
  const isLeague = !next.competition || data.league.toLowerCase().includes(next.competition.toLowerCase().replace(/^bfv-/, ''));

  let body: React.ReactNode;
  if (!opp || opp === own) {
    body = <p className="text-sm text-slate-500">Für {next.opponent ?? 'diesen Gegner'} liegen keine Daten aus der {data.league} vor.</p>;
  } else {
    const A = mode === 'venue' ? viewOf(own, isHome ? 'home' : 'away') : viewOf(own, 'all');
    const B = mode === 'venue' ? viewOf(opp, isHome ? 'away' : 'home') : viewOf(opp, 'all');
    const enough = A.games > 0 && B.games > 0;
    const w = windows(A, B);
    const hl = w.danger === w.chance
      ? [{ i: w.danger, color: C_DANGER, label: 'Gefahr + Chance' }]
      : [{ i: w.danger, color: C_DANGER, label: 'Gefahr' }, { i: w.chance, color: C_CHANCE, label: 'Chance' }];
    const series: BarSeries[] = [
      { label: ownL, for: A.for, against: A.against },
      { label: opp.team, for: B.for, against: B.against, hatched: true },
    ];
    const venueA = isHome ? ' zu Hause' : ' auswärts', venueB = isHome ? ' auswärts' : ' zu Hause';
    body = (
      <>
        <div className="mb-3">
          <Segmented ariaLabel="Vergleich" value={mode} onChange={setMode} options={[
            { value: 'all', label: 'Alle Spiele' }, { value: 'venue', label: 'Spielort-Vergleich' },
          ]} />
        </div>
        <GoalLegend
          a={`${ownL}${mode === 'venue' ? venueA : ''} (${A.games} Sp.)`}
          b={`${opp.team}${mode === 'venue' ? venueB : ''} (${B.games} Sp.)`}
        />
        {enough ? (
          <GoalBars series={series} highlights={hl} height={250} {...scaleOf([A.for, A.against, B.for, B.against], false)} />
        ) : (
          <p className="py-6 text-center text-sm text-slate-500">Für den Spielort-Vergleich liegen noch zu wenige Spiele vor.</p>
        )}
        <h3 className="mb-1 mt-4 font-semibold">Gegnercheck aus Sicht der {ownL}</h3>
        <CheckList items={opponentCheck(own, opp, isHome, ownL)} />
        <p className="mt-2 text-xs text-slate-500">
          Automatisch aus allen bisherigen Ligaspielen abgeleitet (Werte pro Spiel) – ein Anhaltspunkt, keine Prognose.
          {!isLeague && ' Ligadaten, ohne Pokalspiele.'}
        </p>
      </>
    );
  }

  return (
    <section className="card mb-6">
      <div className="text-xs font-semibold uppercase tracking-wide text-club-600">Nächstes Spiel{next.competition && !isLeague ? ` · ${next.competition}` : ''}</div>
      <h2 className="flex items-center gap-2 text-base font-bold">
        {opp && opp !== own && <span className="flex -space-x-1.5">
          <ClubLogo id={(isHome ? own : opp).logoId} name={(isHome ? own : opp).team} own={(isHome ? own : opp).own} size={26} />
          <ClubLogo id={(isHome ? opp : own).logoId} name={(isHome ? opp : own).team} own={(isHome ? opp : own).own} size={26} />
        </span>}
        <span>{title}</span>
      </h2>
      <p className="mb-3 text-sm text-slate-500">
        {formatWeekdayLong(next.starts_at)}, {formatDayMonth(next.starts_at)} · {formatTime(next.starts_at)} Uhr · {isHome ? 'Heimspiel' : 'Auswärtsspiel'}
      </p>
      {body}
    </section>
  );
}

function CheckList({ items }: { items: CheckItem[] }) {
  const cls: Record<CheckItem['kind'], string> = {
    danger: 'border-red-400 bg-red-50',
    chance: 'border-emerald-500 bg-emerald-50',
    note: 'border-amber-400 bg-amber-50',
    info: 'border-slate-300 bg-slate-50',
  };
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={i} className={`rounded-lg border-l-4 px-3 py-2 text-sm leading-snug ${cls[it.kind]}`}>
          {it.text}{it.flag && <> <b className="font-semibold">{it.flag}</b></>}
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- Team-Auswertung */

const VENUES: { value: Venue; label: string }[] = [
  { value: 'all', label: 'Alle' }, { value: 'home', label: 'Heim' }, { value: 'away', label: 'Auswärts' },
];

function Explorer({ data, squad, own, initialOpp }: { data: GoalAnalysis; squad: Squad; own: TeamGoals; initialOpp: string }) {
  const [teamName, setTeamName] = useState(own.team);
  const [oppName, setOppName] = useState(initialOpp);
  const [venue, setVenue] = useState<Venue>('all');
  const [avg, setAvg] = useState<'sum' | 'avg'>('sum');

  const team = data.teams.find((t) => t.team === teamName) ?? own;
  const opp = oppName && oppName !== team.team ? data.teams.find((t) => t.team === oppName) : undefined;
  const raw = [viewOf(team, venue), ...(opp ? [viewOf(opp, venue)] : [])];
  const shown = avg === 'avg' ? raw.map(perGame) : raw;
  // gemeinsame Skala über alle Teams, damit Teamwechsel vergleichbar bleiben
  const scale = scaleOf(data.teams.flatMap((t) => { const v = viewOf(t, venue); const s = avg === 'avg' ? perGame(v) : v; return [s.for, s.against]; }), avg === 'avg');

  const series: BarSeries[] = shown.map((v, i) => ({ label: nameOf(v.team, squad), for: v.for, against: v.against, hatched: i === 1 }));

  return (
    <section className="mb-6">
      <h2 className="mb-2 font-bold">Team-Auswertung und Vergleich</h2>
      <div className="card space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-slate-500">
            Team
            <select className="input mt-1" value={team.team} onChange={(e) => setTeamName(e.target.value)}>
              {data.teams.map((t) => <option key={t.team} value={t.team}>{t.rank}. {nameOf(t, squad)}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-500">
            Vergleich mit
            <select className="input mt-1" value={opp?.team ?? ''} onChange={(e) => setOppName(e.target.value)}>
              <option value="">kein Vergleich</option>
              {data.teams.filter((t) => t !== team).map((t) => <option key={t.team} value={t.team}>{t.rank}. {nameOf(t, squad)}</option>)}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Segmented ariaLabel="Spiele" value={venue} onChange={setVenue} options={VENUES} />
          <Segmented ariaLabel="Werte" value={avg} onChange={setAvg} options={[{ value: 'sum', label: 'Summen' }, { value: 'avg', label: 'Ø/Spiel' }]} />
        </div>

        <p className="text-sm">
          {raw.map((v) => (
            <span key={v.team.team} className="block">
              <b>{nameOf(v.team, squad)}</b> hat in {v.games} Spielen {sum(v.for)} Tore erzielt und {sum(v.against)} kassiert.
              {' '}Die meisten Tore fielen in Minute <b>{topIntervals(v.for)}</b>, die meisten Gegentore in Minute <b>{topIntervals(v.against)}</b>.
            </span>
          ))}
        </p>

        <div>
          <GoalLegend a={opp ? nameOf(team, squad) : undefined} b={opp ? nameOf(opp, squad) : undefined} />
          <GoalBars series={series} avg={avg === 'avg'} height={opp ? 250 : 220} {...scale} />
        </div>

        <div className="space-y-3">
          {raw.map((v) => <PctTable key={v.team.team} v={v} label={nameOf(v.team, squad)} />)}
        </div>
      </div>
    </section>
  );
}

function PctTable({ v, label }: { v: TeamView; label: string }) {
  const H1 = [0, 1, 2], H2 = [3, 4, 5], ALL = [0, 1, 2, 3, 4, 5];
  const tT = sum(v.for), tG = sum(v.against), g = v.games;
  const cols: { head: string; idx: number[] }[] = [
    ...INTERVALS.map((iv, i) => ({ head: iv, idx: [i] })),
    { head: 'Ges.', idx: ALL }, { head: '1. HZ', idx: H1 }, { head: '2. HZ', idx: H2 },
  ];
  const rows: [string, (idx: number[]) => string][] = [
    ['Tore', (idx) => { const x = sum(v.for, idx); return idx.length === 6 ? String(x) : `${x} (${pct(x, tT)} %)`; }],
    ['Gegentore', (idx) => { const x = sum(v.against, idx); return idx.length === 6 ? String(x) : `${x} (${pct(x, tG)} %)`; }],
    ['Differenz', (idx) => signed(sum(v.for, idx) - sum(v.against, idx))],
    ['Ø Tore', (idx) => (g ? fmt(sum(v.for, idx) / g) : '–')],
    ['Ø Gegentore', (idx) => (g ? fmt(sum(v.against, idx) / g) : '–')],
  ];
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full text-xs tabular-nums">
        <caption className="pb-1 text-left text-sm font-semibold">{label} ({g} Spiele)</caption>
        <thead className="text-[10px] uppercase text-slate-500">
          <tr>
            <th className="sticky left-0 bg-white py-1 pr-2 text-left" />
            {cols.map((c) => <th key={c.head} className="whitespace-nowrap px-1.5 py-1 text-right">{c.head}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, fn]) => (
            <tr key={name} className="border-t border-slate-100">
              <td className="sticky left-0 whitespace-nowrap bg-white py-1 pr-2 font-medium">{name}</td>
              {cols.map((c) => <td key={c.head} className="whitespace-nowrap px-1.5 py-1 text-right">{fn(c.idx)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------------------------------------------------------- Alle Teams */

function AllTeams({ data, squad }: { data: GoalAnalysis; squad: Squad }) {
  const [open, setOpen] = useState(false);
  const scale = scaleOf(data.teams.flatMap((t) => { const v = viewOf(t, 'all'); return [v.for, v.against]; }), false);
  const teams = open ? data.teams : data.teams.slice(0, 4);
  return (
    <section className="mb-6">
      <h2 className="mb-1 font-bold">Alle Teams im Vergleich</h2>
      <GoalLegend />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {teams.map((t) => {
          const v = viewOf(t, 'all');
          return (
            <div key={t.team} className={`card !p-3 ${t.own ? 'ring-2 ring-club-500' : ''}`}>
              <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold"><ClubLogo id={t.logoId} name={t.team} own={t.own} size={20} />{t.rank}. {nameOf(t, squad)} <span className="font-normal text-slate-500">· {sum(v.for)}:{sum(v.against)} in {v.games} Sp.</span></h3>
              <GoalBars series={[{ label: t.team, for: v.for, against: v.against }]} small interactive={false} height={150} {...scale} />
            </div>
          );
        })}
      </div>
      {!open && data.teams.length > 4 && (
        <button className="btn-secondary mt-3 w-full" onClick={() => setOpen(true)}>Alle {data.teams.length} Teams anzeigen</button>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- Summen */

function Totals({ data, squad }: { data: GoalAnalysis; squad: Squad }) {
  return (
    <section>
      <h2 className="mb-2 font-bold">Summen pro Team</h2>
      <div className="card overflow-x-auto !p-0">
        <table className="w-full text-xs tabular-nums">
          <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
            <tr>
              <th className="py-2 pl-3 text-left">#</th>
              <th className="py-2 text-left">Team</th>
              <th className="px-1.5 text-right">Sp.</th>
              <th className="px-1.5 text-right">Tore</th>
              <th className="px-1.5 text-right">Heim</th>
              <th className="px-1.5 text-right">Ausw.</th>
              <th className="px-1.5 text-right">Diff.</th>
              <th className="px-1.5 text-left">Meiste Tore</th>
              <th className="px-1.5 pr-3 text-left">Meiste Gegentore</th>
            </tr>
          </thead>
          <tbody>
            {data.teams.map((t) => {
              const v = viewOf(t, 'all');
              const f = sum(v.for), a = sum(v.against);
              return (
                <tr key={t.team} className={`border-t border-slate-100 ${t.own ? 'bg-club-50 font-semibold' : ''}`}>
                  <td className="py-1.5 pl-3 pr-2">{t.rank}</td>
                  <td className="min-w-[8rem] py-1.5"><span className="flex items-center gap-1.5"><ClubLogo id={t.logoId} name={t.team} own={t.own} size={18} />{nameOf(t, squad)}</span></td>
                  <td className="px-1.5 text-right">{t.games}</td>
                  <td className="whitespace-nowrap px-1.5 text-right">{f}:{a}</td>
                  <td className="whitespace-nowrap px-1.5 text-right">{sum(t.home.for)}:{sum(t.home.against)}</td>
                  <td className="whitespace-nowrap px-1.5 text-right">{sum(t.away.for)}:{sum(t.away.against)}</td>
                  <td className="px-1.5 text-right">{f - a > 0 ? '+' : ''}{f - a}</td>
                  <td className="whitespace-nowrap px-1.5">{topIntervals(v.for)}</td>
                  <td className="whitespace-nowrap px-1.5 pr-3">{topIntervals(v.against)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {data.incompleteReports > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> In {data.incompleteReports} Spielbericht{data.incompleteReports === 1 ? '' : 'en'} fehlen Torminuten.
        </p>
      )}
    </section>
  );
}
