import type { PlayerRole, StaffFunction } from '../lib/types';
import { FUNCTION_LABELS, ROLE_LABELS } from '../lib/types';

/** Position und (optional) Funktion im Team – getrennt, z. B. Torwart + Co-Trainer */
export function RoleFields({ role, setRole, fn, setFn }: {
  role: PlayerRole; setRole: (v: PlayerRole) => void;
  fn: StaffFunction | null; setFn: (v: StaffFunction | null) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label className="label">Position</label>
        <select className="input" value={role} onChange={(e) => setRole(e.target.value as PlayerRole)}>
          {(Object.keys(ROLE_LABELS) as PlayerRole[]).map((r) => (
            <option key={r} value={r}>{r === 'STAFF' ? 'Kein Spieler' : ROLE_LABELS[r]}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Funktion</label>
        <select className="input" value={fn ?? ''} onChange={(e) => setFn((e.target.value || null) as StaffFunction | null)}>
          <option value="">{role === 'STAFF' ? 'Bitte wählen' : 'Keine'}</option>
          {(Object.keys(FUNCTION_LABELS) as StaffFunction[]).map((f) => <option key={f} value={f}>{FUNCTION_LABELS[f]}</option>)}
        </select>
      </div>
      <p className="col-span-2 -mt-1 text-xs text-slate-500">Funktion nur, wenn du z. B. Verantwortlicher, Spielertrainer oder Betreuer bist.</p>
    </div>
  );
}
