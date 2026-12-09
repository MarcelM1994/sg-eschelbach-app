import type { Roster } from '../lib/eventUtils';
import type { Player } from '../lib/types';

const roleTag = (p: Player) =>
  p.role === 'GK' ? <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-800">TW</span>
  : p.role === 'STAFF' ? <span className="ml-1 rounded bg-slate-200 px-1 text-[10px] font-bold text-slate-700">STAFF</span>
  : null;

function Section({ title, color, count, children }: { title: string; color: string; count: number; children: React.ReactNode }) {
  return (
    <div>
      <h4 className={`mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide ${color}`}>
        {title} <span className="rounded-full bg-slate-100 px-1.5 text-slate-600">{count}</span>
      </h4>
      {count === 0 ? <p className="text-sm text-slate-400">–</p> : children}
    </div>
  );
}

export function RosterView({
  roster, highlightId, onPlayerClick,
}: { roster: Roster; highlightId?: string | null; onPlayerClick?: (p: Player) => void }) {
  const nameCls = (id: string) => (id === highlightId ? 'font-semibold text-club-700' : 'text-slate-800');
  const Name = ({ p, children }: { p: Player; children: React.ReactNode }) =>
    onPlayerClick ? (
      <button type="button" onClick={() => onPlayerClick(p)} className="text-left underline decoration-slate-300 decoration-dotted underline-offset-2 hover:decoration-club-500">
        {children}
      </button>
    ) : <>{children}</>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Section title="Zusagen" color="text-emerald-700" count={roster.yes.length}>
        <ul className="space-y-0.5 text-sm">
          {roster.yes.map(({ player }) => (
            <li key={player.id} className={nameCls(player.id)}><Name p={player}>{player.name}{roleTag(player)}</Name></li>
          ))}
        </ul>
      </Section>
      <Section title="Unsicher" color="text-amber-700" count={roster.maybe.length}>
        <ul className="space-y-0.5 text-sm">
          {roster.maybe.map(({ player, att }) => (
            <li key={player.id} className={nameCls(player.id)}>
              <Name p={player}>{player.name}{roleTag(player)}</Name>
              {att.reason && <span className="text-slate-500"> – {att.reason}</span>}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Absagen" color="text-red-700" count={roster.no.length}>
        <ul className="space-y-0.5 text-sm">
          {roster.no.map(({ player, att }) => (
            <li key={player.id} className={nameCls(player.id)}>
              <Name p={player}>{player.name}{roleTag(player)}</Name>
              {att.reason && <span className="text-slate-500"> – {att.reason}</span>}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Noch keine Rückmeldung" color="text-slate-500" count={roster.open.length}>
        <p className="text-sm text-slate-600">
          {roster.open.map((p, i) => (
            <span key={p.id} className={p.id === highlightId ? 'font-semibold text-club-700' : ''}>
              <Name p={p}>{p.name}{p.role === 'GK' ? ' (TW)' : ''}</Name>{i < roster.open.length - 1 ? ', ' : ''}
            </span>
          ))}
        </p>
      </Section>
    </div>
  );
}
