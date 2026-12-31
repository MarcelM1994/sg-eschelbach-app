import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, UserX, UserCheck } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import type { ClubData } from '../hooks/useClubData';
import * as api from '../lib/api';
import type { Player, PlayerRole, Squad } from '../lib/types';
import { FUNCTION_LABELS, ROLE_LABELS, SQUADS } from '../lib/types';
import type { StaffFunction } from '../lib/types';

const ROLES: PlayerRole[] = ['GK', 'FIELD', 'STAFF'];
const ROLE_SHORT: Record<PlayerRole, string> = { GK: 'TW', FIELD: 'SP', STAFF: 'STAFF' };

export function PlayersAdmin({ data }: { data: ClubData }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<Player> | null>(null);
  const [filter, setFilter] = useState<'ALL' | Squad>('ALL');
  const [showInactive, setShowInactive] = useState(false);

  const list = useMemo(
    () =>
      data.players
        .filter((p) => (showInactive ? true : p.is_active))
        .filter((p) => filter === 'ALL' || p.squads.includes(filter))
        .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name, 'de')),
    [data.players, filter, showInactive],
  );

  const counts = useMemo(() => {
    const act = data.players.filter((p) => p.is_active && p.role !== 'STAFF');
    return SQUADS.map((s) => ({ s, n: act.filter((p) => p.squads.includes(s)).length, gk: act.filter((p) => p.squads.includes(s) && p.role === 'GK').length }));
  }, [data.players]);

  async function toggleActive(p: Player) {
    await api.savePlayer({ ...p, is_active: !p.is_active });
    await data.reload();
    toast(p.is_active ? `${p.name} deaktiviert` : `${p.name} aktiviert`);
  }

  async function remove(p: Player) {
    if (!confirm(`${p.name} endgültig löschen? Alle Rückmeldungen werden entfernt. (Tipp: Deaktivieren behält die Historie.)`)) return;
    await api.deletePlayer(p.id);
    await data.reload();
    toast('Spieler gelöscht');
  }

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
        {counts.map((c) => (
          <div key={c.s} className="card !p-3">
            <div className="text-xs text-slate-500">{c.s}</div>
            <div className="font-semibold">{c.n} Spieler · {c.gk} TW</div>
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button onClick={() => setEditing({ role: 'FIELD', squads: ['1. Mannschaft'], is_active: true })} className="btn-primary">
          <Plus size={16} /> Spieler
        </button>
        <select className="input !w-auto" value={filter} onChange={(e) => setFilter(e.target.value as 'ALL' | Squad)}>
          <option value="ALL">Alle Mannschaften</option>
          {SQUADS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 accent-club-600" />
          Inaktive zeigen
        </label>
      </div>

      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {list.map((p) => (
          <li key={p.id} className={`flex items-center gap-3 px-3 py-2.5 ${p.is_active ? '' : 'opacity-50'}`}>
            <span className={`w-12 shrink-0 rounded-md py-0.5 text-center text-[11px] font-bold ${
              p.role === 'GK' ? 'bg-amber-100 text-amber-800' : p.role === 'STAFF' ? 'bg-slate-200 text-slate-700' : 'bg-club-100 text-club-700'
            }`}>{ROLE_SHORT[p.role]}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{p.name}</div>
              <div className="text-xs text-slate-500">
                {p.squads.map((s) => s.replace(' Mannschaft', '')).join(' + ')} Mannschaft
                {p.staff_function && <span className="ml-1.5 rounded bg-slate-200 px-1 font-semibold text-slate-700">{FUNCTION_LABELS[p.staff_function]}</span>}
                {p.is_cashier && <span className="ml-1.5 rounded bg-emerald-100 px-1 font-semibold text-emerald-800">Kasse</span>}
              </div>
            </div>
            <button onClick={() => setEditing(p)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Bearbeiten"><Pencil size={16} /></button>
            <button onClick={() => toggleActive(p)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={p.is_active ? 'Deaktivieren' : 'Aktivieren'}>
              {p.is_active ? <UserX size={16} /> : <UserCheck size={16} />}
            </button>
            <button onClick={() => remove(p)} className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Löschen"><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>

      {editing && (
        <PlayerForm
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (p) => {
            await api.savePlayer(p);
            await data.reload();
            toast('Spieler gespeichert');
          }}
        />
      )}
    </div>
  );
}

function PlayerForm({
  initial, onSave, onClose,
}: { initial: Partial<Player>; onSave: (p: Partial<Player> & Pick<Player, 'name' | 'role' | 'squads'>) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(initial.name ?? '');
  const [role, setRole] = useState<PlayerRole>(initial.role ?? 'FIELD');
  const [squads, setSquads] = useState<Squad[]>(initial.squads ?? ['1. Mannschaft']);
  const [fn, setFn] = useState<StaffFunction | null>(initial.staff_function ?? null);
  const [cashier, setCashier] = useState(!!initial.is_cashier);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setErr('Name fehlt');
    if (!squads.length) return setErr('Mindestens eine Mannschaft wählen');
    setSaving(true);
    try {
      await onSave({ ...(initial.id ? { id: initial.id } : {}), name: name.trim(), role, staff_function: fn, is_cashier: cashier, squads: SQUADS.filter((s) => squads.includes(s)), is_active: initial.is_active ?? true });
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={initial.id ? 'Spieler bearbeiten' : 'Neuer Spieler'}
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          {err && <span className="mr-auto text-sm text-red-600">{err}</span>}
          <button onClick={onClose} className="btn-secondary ml-auto">Abbrechen</button>
          <button form="player-form" disabled={saving} className="btn-primary">Speichern</button>
        </div>
      }
    >
      <form id="player-form" onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="label">Name</span>
          <input autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Vorname Nachname" />
        </label>
        <div>
          <span className="label">Position</span>
          <div className="grid grid-cols-3 gap-1.5">
            {ROLES.map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => setRole(r)}
                title={ROLE_LABELS[r]}
                className={`rounded-xl border-2 py-2 text-xs font-bold ${role === r ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-200 text-slate-600'}`}
              >
                {r === 'STAFF' ? 'Kein Spieler' : ROLE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="label">Funktion</span>
          <select className="input" value={fn ?? ''} onChange={(e) => setFn((e.target.value || null) as StaffFunction | null)}>
            <option value="">Keine</option>
            {(Object.keys(FUNCTION_LABELS) as StaffFunction[]).map((f) => <option key={f} value={f}>{FUNCTION_LABELS[f]}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-club-600" checked={cashier} onChange={(e) => setCashier(e.target.checked)} />
          Kassenwart – darf Strafen und Kasse ohne PIN verwalten
        </label>
        <div>
          <span className="label">Mannschaft(en)</span>
          <div className="grid grid-cols-2 gap-2">
            {SQUADS.map((s) => (
              <label key={s} className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-medium ${squads.includes(s) ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-200'}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-club-600"
                  checked={squads.includes(s)}
                  onChange={(e) => setSquads((cur) => (e.target.checked ? [...cur, s] : cur.filter((x) => x !== s)))}
                />
                {s}
              </label>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
