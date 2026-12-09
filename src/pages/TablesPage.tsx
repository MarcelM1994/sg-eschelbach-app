import { useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, Loader2, Target } from 'lucide-react';
import { Segmented } from '../components/Segmented';
import { ClubLogo } from '../components/ClubLogo';
import type { LeagueTable } from '../hooks/useTables';
import { formatDate, formatTime } from '../lib/time';
import { config } from '../config';

export function TablesPage({ tables, error }: { tables: LeagueTable[] | null; error: string | null }) {
  const [squad, setSquad] = useState<string>('1. Mannschaft');
  const table = tables?.find((t) => t.squad === squad);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <div className="mb-4">
        <Segmented ariaLabel="Mannschaft" value={squad} onChange={setSquad} options={[
          { value: '1. Mannschaft', label: '1. Mannschaft' }, { value: '2. Mannschaft', label: '2. Mannschaft' },
        ]} />
      </div>
      {!tables ? (
        error ? <ErrorBox error={error} /> : <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>
      ) : !table ? (
        <ErrorBox error={error ?? 'Für diese Mannschaft gibt es aktuell keine Tabelle.'} />
      ) : (
        <>
          <h1 className="mb-2 text-lg font-bold">{table.league}</h1>
          <LeagueTableView table={table} />
          <a href={`#/toranalyse${squad === '2. Mannschaft' ? '/2' : ''}`} className="card mt-3 flex items-center gap-3 !py-3">
            <Target size={20} className="shrink-0 text-club-600" />
            <span className="flex-1">
              <span className="block font-semibold">Toranalyse</span>
              <span className="block text-xs text-slate-500">Wann fallen die Tore? 15-Minuten-Abschnitte und Gegnercheck</span>
            </span>
            <ChevronRight size={18} className="text-slate-400" />
          </a>
          <p className="mt-2 text-xs text-slate-500">
            Quelle: fussball.de · Stand {formatDate(table.fetchedAt)}, {formatTime(table.fetchedAt)} Uhr
            {error && ' · (offline – letzter bekannter Stand)'}
          </p>
        </>
      )}
    </div>
  );
}

function ErrorBox({ error }: { error: string }) {
  return <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Tabelle konnte nicht geladen werden: {error}</div>;
}

const Trend = ({ t }: { t: LeagueTable['rows'][number]['trend'] }) =>
  t === 'up' ? <ArrowUpRight size={14} className="text-emerald-600" />
  : t === 'down' ? <ArrowDownRight size={14} className="text-red-600" />
  : t === 'same' ? <ArrowRight size={14} className="text-slate-300" /> : <span className="w-3.5" />;

/** Komplette Tabelle; mit `around` nur der Ausschnitt um das eigene Team */
export function LeagueTableView({ table, around }: { table: LeagueTable; around?: number }) {
  let rows = table.rows;
  if (around != null) {
    const i = rows.findIndex((r) => r.own);
    const from = Math.max(0, Math.min(i - around, rows.length - (2 * around + 1)));
    rows = rows.slice(from, from + 2 * around + 1);
  }
  const ownLabel = table.squad === '2. Mannschaft' ? `${config.clubShortName} II` : config.clubShortName;
  return (
    <div className="card overflow-hidden !p-0">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
          <tr>
            <th className="py-2 pl-3 text-left">#</th>
            <th className="py-2 text-left">Mannschaft</th>
            <th className="px-1 py-2 text-right">Sp</th>
            <th className="hidden px-1 py-2 text-right sm:table-cell">S</th>
            <th className="hidden px-1 py-2 text-right sm:table-cell">U</th>
            <th className="hidden px-1 py-2 text-right sm:table-cell">N</th>
            <th className="px-1 py-2 text-right">Tore</th>
            <th className="hidden px-1 py-2 text-right sm:table-cell">Diff</th>
            <th className="py-2 pl-1 pr-3 text-right">Pkt</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.rank + r.team} className={r.own ? 'bg-club-600 font-bold text-white' : ''}>
              <td className="py-2 pl-3">
                <span className="flex items-center gap-0.5">{r.rank}.{!r.own && <Trend t={r.trend} />}</span>
              </td>
              <td className="py-2 pr-1 leading-tight">
                <span className="flex items-center gap-2">
                  <ClubLogo id={r.logoId} name={r.team} own={r.own} size={22} className={r.own ? 'rounded-full bg-white p-0.5' : ''} />
                  <span>{r.own ? ownLabel : r.team}</span>
                </span>
              </td>
              <td className="px-1 py-2 text-right">{r.played}</td>
              <td className="hidden px-1 py-2 text-right sm:table-cell">{r.won}</td>
              <td className="hidden px-1 py-2 text-right sm:table-cell">{r.drawn}</td>
              <td className="hidden px-1 py-2 text-right sm:table-cell">{r.lost}</td>
              <td className="whitespace-nowrap px-1 py-2 text-right">{r.goals}</td>
              <td className="hidden px-1 py-2 text-right sm:table-cell">{r.diff > 0 ? `+${r.diff}` : r.diff}</td>
              <td className="py-2 pl-1 pr-3 text-right font-bold">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
