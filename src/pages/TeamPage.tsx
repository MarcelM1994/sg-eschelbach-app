import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Segmented } from '../components/Segmented';
import { formatBirthday } from '../lib/birthday';
import type { Player, PlayerRole } from '../lib/types';
import { FUNCTION_LABELS } from '../lib/types';

const GROUPS: { role: PlayerRole; label: string }[] = [
  { role: 'GK', label: 'Tor' }, { role: 'DEF', label: 'Abwehr' }, { role: 'MID', label: 'Mittelfeld' },
  { role: 'FWD', label: 'Sturm' },
];

const FN_ORDER = Object.keys(FUNCTION_LABELS);

export function TeamPage({ players, currentPlayer }: { players: Player[]; currentPlayer: Player | null }) {
  const [squad, setSquad] = useState<'ALL' | '1. Mannschaft' | '2. Mannschaft'>('ALL');
  const list = players.filter((p) => p.is_active && (squad === 'ALL' || p.squads.includes(squad)));
  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <div className="mb-4">
        <Segmented ariaLabel="Mannschaft" value={squad} onChange={setSquad} options={[
          { value: 'ALL', label: 'Alle' }, { value: '1. Mannschaft', label: '1. Mannschaft' }, { value: '2. Mannschaft', label: '2. Mannschaft' },
        ]} />
      </div>
      {[
        // Trainer & Staff: alle mit Funktion (auch Spielertrainer) und reine Staff-Mitglieder
        { key: 'STAFF', label: 'Trainer & Staff', ps: list.filter((p) => p.staff_function || p.role === 'STAFF')
          .sort((a, b) => FN_ORDER.indexOf(a.staff_function ?? '') - FN_ORDER.indexOf(b.staff_function ?? '') || a.name.localeCompare(b.name, 'de')) },
        ...GROUPS.map((g) => ({ key: g.role, label: g.label, ps: list.filter((p) => p.role === g.role) })),
      ].map((g) => {
        const ps = g.ps;
        if (!ps.length) return null;
        return (
          <section key={g.key} className="mb-5">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.label} ({ps.length})</h2>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {ps.map((p) => {
                const shown = !!p.profile_consent_at;
                return (
                  <li key={p.id} className={`card flex flex-col items-center !p-3 text-center ${p.id === currentPlayer?.id ? 'ring-2 ring-club-500' : ''}`}>
                    <Avatar player={shown ? p : { name: p.name, photo_url: null }} size={64} />
                    <div className="mt-2 text-sm font-semibold leading-tight">{p.name}</div>
                    {g.key === 'STAFF' ? (
                      p.staff_function && <div className="text-xs font-medium text-club-700">{FUNCTION_LABELS[p.staff_function]}</div>
                    ) : p.staff_function && <div className="text-[11px] text-slate-500">{FUNCTION_LABELS[p.staff_function]}</div>}
                    <div className="text-xs text-slate-500">
                      {shown && p.shirt_number ? `#${p.shirt_number}` : ''}
                      {shown && p.shirt_number && p.birthday ? ' · ' : ''}
                      {shown && p.birthday ? `🎂 ${formatBirthday(p)}` : ''}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="text-center text-xs text-slate-500">Foto & Geburtstag ergänzen: Mehr → Mein Profil</p>
    </div>
  );
}
