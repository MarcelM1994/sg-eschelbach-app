import { useEffect, useState } from 'react';
import { Hourglass } from 'lucide-react';
import * as api from '../lib/api';
import { formatEuro } from '../lib/money';

/** Strafen aus der alten Kasse, deren Spieler sich noch nicht registriert hat */
export function PendingFines() {
  const [rows, setRows] = useState<api.PendingFine[]>([]);
  useEffect(() => { void api.fetchPendingFines().then(setRows); }, []);
  if (!rows.length) return null;

  const byName = new Map<string, api.PendingFine[]>();
  for (const r of rows) byName.set(r.name, [...(byName.get(r.name) ?? []), r]);
  const total = rows.reduce((s, r) => s + r.amount_cents, 0);

  return (
    <details className="card mb-4 border-amber-200 bg-amber-50 !p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-amber-900">
        <Hourglass size={16} /> {rows.length} Strafen ({formatEuro(total)}) warten auf Registrierung
      </summary>
      <p className="mt-2 text-xs text-amber-800">
        Aus der alten Kasse übernommen. Sie erscheinen automatisch beim Spieler, sobald er sich mit diesem Namen registriert.
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {[...byName.entries()].map(([name, list]) => (
          <li key={name} className="flex justify-between gap-2">
            <span>{name} <span className="text-xs text-slate-500">({list.length}×)</span></span>
            <b>{formatEuro(list.reduce((s, r) => s + r.amount_cents, 0))}</b>
          </li>
        ))}
      </ul>
    </details>
  );
}
