import { useMemo, useState } from 'react';
import { Search, UserRound } from 'lucide-react';
import { Modal } from './Modal';
import type { Player } from '../lib/types';
import { ROLE_LABELS, SQUADS } from '../lib/types';

interface Props {
  players: Player[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}

export function PlayerPicker({ players, selectedId, onSelect, onClose }: Props) {
  const [q, setQ] = useState('');
  const active = useMemo(() => players.filter((p) => p.is_active), [players]);
  const filtered = useMemo(
    () => active.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())),
    [active, q],
  );

  // Spieler in beiden Teams nur einmal anzeigen (unter der 1. Mannschaft)
  const groups = SQUADS.map((s, i) => ({
    squad: s,
    players: filtered.filter((p) => p.squads.includes(s) && (i === 0 || !p.squads.includes(SQUADS[0]))),
  }));

  return (
    <Modal title="Wer bist du?" onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">
        Wähle deinen Namen. Die Auswahl wird auf diesem Gerät gespeichert.
      </p>
      <label className="relative mb-4 block">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Namen suchen …"
          className="input pl-10"
        />
      </label>
      {groups.map((g) =>
        g.players.length ? (
          <div key={g.squad} className="mb-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.squad}</h3>
            <ul className="grid grid-cols-1 gap-1.5">
              {g.players.map((p) => (
                <li key={p.id}>
                  <button
                    onClick={() => {
                      onSelect(p.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                      p.id === selectedId
                        ? 'border-club-500 bg-club-50 text-club-700'
                        : 'border-slate-200 hover:border-club-500 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-medium">{p.name}</span>
                    <span className="text-xs text-slate-500">
                      {ROLE_LABELS[p.role]}
                      {p.squads.length > 1 ? ' · 1+2' : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      {filtered.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Kein Spieler gefunden.</p>}
      {selectedId && (
        <button
          onClick={() => {
            onSelect(null);
            onClose();
          }}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm text-slate-500 hover:bg-slate-100"
        >
          <UserRound size={16} /> Auswahl zurücksetzen
        </button>
      )}
    </Modal>
  );
}
