import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Loader2 } from 'lucide-react';
import { Segmented } from '../components/Segmented';
import * as api from '../lib/api';
import { addDays, berlinToIso, formatDate, todayBerlin } from '../lib/time';
import type { Attendance, ClubEvent, Player } from '../lib/types';

type Period = 'SEASON' | '30' | '90';
type SquadFilter = 'ALL' | '1' | '2';

/** Saisonbeginn: 1. Juli */
function seasonStartIso(): string {
  const [y, m] = todayBerlin().split('-').map(Number);
  return berlinToIso(m >= 7 ? y : y - 1, 7, 1, 0, 0);
}

interface Props {
  players: Player[];
  currentPlayer: Player | null;
  /** ändert sich bei Live-Updates → neu laden */
  version: unknown;
}

export function StatsPage({ players, currentPlayer, version }: Props) {
  const [period, setPeriod] = useState<Period>('SEASON');
  const [squad, setSquad] = useState<SquadFilter>('ALL');
  const [data, setData] = useState<{ events: ClubEvent[]; attendances: Attendance[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.fetchStatsData(seasonStartIso())
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => { alive = false; };
  }, [version]);

  const stats = useMemo(() => {
    if (!data) return null;
    const from =
      period === 'SEASON' ? seasonStartIso()
      : berlinToIso(...(addDays(todayBerlin(), -Number(period)).split('-').map(Number) as [number, number, number]), 0, 0);
    const now = new Date().toISOString();
    const squadName = squad === '1' ? '1. Mannschaft' : squad === '2' ? '2. Mannschaft' : null;
    // nur stattgefundene (vergangene, nicht abgesagte) Trainings
    const trainings = data.events.filter(
      (e) => e.match_status !== 'CANCELED' && e.starts_at >= from && e.starts_at <= now &&
        (!squadName || e.squad === 'BOTH' || e.squad === squadName),
    );
    const att = new Map(data.attendances.map((a) => [`${a.event_id}|${a.player_id}`, a]));
    const relevant = players.filter((p) => p.is_active && p.role !== 'STAFF' && (!squadName || p.squads.includes(squadName)));

    const rows = relevant
      .map((p) => {
        let yes = 0, no = 0, maybe = 0, none = 0;
        for (const t of trainings) {
          if (t.squad !== 'BOTH' && !p.squads.includes(t.squad)) continue;
          const a = att.get(`${t.id}|${p.id}`);
          if (!a) none++;
          else if (a.status === 'YES') yes++;
          else if (a.status === 'NO') no++;
          else maybe++;
        }
        const total = yes + no + maybe + none;
        return { p, yes, no, maybe, none, total, rate: total ? yes / total : 0 };
      })
      .sort((a, b) => b.rate - a.rate || b.yes - a.yes || a.p.name.localeCompare(b.p.name, 'de'));

    const perTraining = trainings.map((t) => ({
      t,
      yes: data.attendances.filter((a) => a.event_id === t.id && a.status === 'YES' && relevant.some((p) => p.id === a.player_id)).length,
    }));
    const avg = perTraining.length ? perTraining.reduce((s, x) => s + x.yes, 0) / perTraining.length : 0;
    const avgRate = rows.length ? rows.reduce((s, r) => s + r.rate, 0) / rows.length : 0;
    return { trainings, rows, perTraining, avg, avgRate };
  }, [data, period, squad, players]);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <h1 className="mb-3 flex items-center gap-2 text-xl font-bold"><BarChart3 size={22} className="text-club-600" /> Trainingsbeteiligung</h1>
      <div className="mb-4 space-y-2">
        <Segmented ariaLabel="Zeitraum" value={period} onChange={setPeriod} options={[
          { value: 'SEASON', label: 'Saison' }, { value: '90', label: '90 Tage' }, { value: '30', label: '30 Tage' },
        ]} />
        <Segmented ariaLabel="Mannschaft" value={squad} onChange={setSquad} options={[
          { value: 'ALL', label: 'Alle' }, { value: '1', label: '1. Mannschaft' }, { value: '2', label: '2. Mannschaft' },
        ]} />
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {!stats ? (
        !error && <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>
      ) : stats.trainings.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">Im gewählten Zeitraum hat noch kein Training stattgefunden.</p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2">
            <Tile label="Trainings" value={String(stats.trainings.length)} />
            <Tile label="Ø dabei" value={stats.avg.toFixed(1).replace('.', ',')} />
            <Tile label="Ø Quote" value={`${Math.round(stats.avgRate * 100)} %`} />
          </div>

          <div className="card !p-0">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 text-[11px] font-semibold uppercase text-slate-500">
              <span className="w-6">#</span><span className="flex-1">Spieler</span><span className="w-24 text-right">dabei</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {stats.rows.map((r, i) => {
                const me = r.p.id === currentPlayer?.id;
                const pct = Math.round(r.rate * 100);
                return (
                  <li key={r.p.id} className={`px-4 py-2.5 ${me ? 'bg-club-50' : ''}`}>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="w-6 text-slate-400 tabular-nums">{i + 1}</span>
                      <span className={`min-w-0 flex-1 truncate ${me ? 'font-bold text-club-700' : 'font-medium'}`}>
                        {r.p.name}{r.p.role === 'GK' ? ' (TW)' : ''}
                      </span>
                      <span className="w-24 text-right tabular-nums">
                        <b>{pct} %</b> <span className="text-xs text-slate-500">{r.yes}/{r.total}</span>
                      </span>
                    </div>
                    <div className="ml-8 mt-1.5 flex h-2 overflow-hidden rounded-full bg-slate-100" title={`dabei ${r.yes} · abgesagt ${r.no} · unsicher ${r.maybe} · keine Rückmeldung ${r.none}`}>
                      <div className="bg-emerald-500" style={{ width: `${(r.yes / r.total) * 100}%` }} />
                      <div className="bg-amber-400" style={{ width: `${(r.maybe / r.total) * 100}%` }} />
                      <div className="bg-red-400" style={{ width: `${(r.no / r.total) * 100}%` }} />
                    </div>
                    {(r.no > 0 || r.none > 0) && (
                      <div className="ml-8 mt-1 text-xs text-slate-500">
                        {r.no > 0 && <>{r.no}× abgesagt</>}{r.no > 0 && r.none > 0 && ' · '}
                        {r.none > 0 && <span className="text-club-600">{r.none}× ohne Rückmeldung</span>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
            <Legend cls="bg-emerald-500" label="dabei" /><Legend cls="bg-amber-400" label="unsicher" />
            <Legend cls="bg-red-400" label="abgesagt" /><Legend cls="bg-slate-100 border border-slate-200" label="keine Rückmeldung" />
          </div>

          <h2 className="mb-2 mt-6 font-bold">Teilnehmer je Training</h2>
          <ul className="card divide-y divide-slate-100 !py-1">
            {[...stats.perTraining].reverse().map(({ t, yes }) => (
              <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="w-24 shrink-0 text-slate-600">{formatDate(t.starts_at)}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-club-600" style={{ width: `${Math.min(100, (yes / Math.max(1, ...stats.perTraining.map((x) => x.yes))) * 100)}%` }} />
                </div>
                <span className="w-8 text-right font-semibold tabular-nums">{yes}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Grundlage sind die Rückmeldungen in der App. Trainer können nach dem Training im Termin die tatsächliche Teilnahme korrigieren (Namen antippen).
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="card !p-3 text-center">
      <div className="text-xl font-extrabold">{value}</div>
      <div className="text-[11px] uppercase text-slate-500">{label}</div>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return <span className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-full ${cls}`} /> {label}</span>;
}
