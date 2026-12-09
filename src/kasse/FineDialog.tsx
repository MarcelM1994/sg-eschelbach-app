import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { Modal } from '../components/Modal';
import type { KasseState } from '../hooks/useKasse';
import * as api from '../lib/api';
import { formatEuro, parseEuro } from '../lib/money';
import { todayBerlin } from '../lib/time';
import type { Player } from '../lib/types';

interface Props {
  kasse: KasseState;
  players: Player[];
  onClose: () => void;
  onSaved: (count: number) => void;
}

/** Kassier trägt eine Strafe für einen oder mehrere Spieler ein. */
export function FineDialog({ kasse, players, onClose, onSaved }: Props) {
  const catalog = kasse.catalog.filter((c) => c.is_active);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [catalogId, setCatalogId] = useState<string>(catalog[0]?.id ?? 'custom');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(catalog[0] ? (catalog[0].amount_cents / 100).toFixed(2).replace('.', ',') : '');
  const [date, setDate] = useState(todayBerlin());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = useMemo(
    () => players.filter((p) => p.is_active && p.name.toLowerCase().includes(query.toLowerCase())),
    [players, query],
  );

  function pickCatalog(id: string) {
    setCatalogId(id);
    const item = catalog.find((c) => c.id === id);
    if (item) setAmount((item.amount_cents / 100).toFixed(2).replace('.', ','));
  }

  function toggle(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const cents = parseEuro(amount);
  const item = catalog.find((c) => c.id === catalogId);
  const finalTitle = catalogId === 'custom' ? title.trim() : item?.name ?? '';
  const valid = selected.size > 0 && cents != null && !!finalTitle;

  async function save() {
    if (!valid || cents == null) return;
    setSaving(true);
    setError(null);
    try {
      await api.createFines(
        [...selected].map((player_id) => ({
          player_id,
          catalog_id: catalogId === 'custom' ? null : catalogId,
          title: finalTitle,
          amount_cents: cents,
          note: note.trim() || null,
          fine_date: date,
        })),
      );
      await kasse.reload();
      onSaved(selected.size);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Strafe eintragen"
      onClose={onClose}
      wide
      footer={
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-secondary flex-1">Abbrechen</button>
          <button disabled={!valid || saving} onClick={save} className="btn-primary flex-1">
            {selected.size > 1 ? `${selected.size} Strafen` : 'Strafe'} eintragen
            {cents != null && selected.size > 0 && ` (${formatEuro(cents * selected.size)})`}
          </button>
        </div>
      }
    >
      <label className="label">Strafe</label>
      <select className="input mb-3" value={catalogId} onChange={(e) => pickCatalog(e.target.value)}>
        {catalog.map((c) => (
          <option key={c.id} value={c.id}>{c.name} – {formatEuro(c.amount_cents)}</option>
        ))}
        <option value="custom">Andere Strafe (frei eingeben)…</option>
      </select>
      {catalogId === 'custom' && (
        <input className="input mb-3" placeholder="Bezeichnung" value={title} onChange={(e) => setTitle(e.target.value)} />
      )}
      <div className="mb-3 grid grid-cols-2 gap-3">
        <div>
          <label className="label">Betrag (€)</label>
          <input className={`input ${amount && cents == null ? 'border-red-500' : ''}`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div>
          <label className="label">Datum</label>
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <label className="label">Notiz (optional)</label>
      <input className="input mb-4" placeholder="z. B. Training 14.10." value={note} onChange={(e) => setNote(e.target.value)} />

      <label className="label">Spieler ({selected.size} ausgewählt)</label>
      <div className="relative mb-2">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Name suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
        {visible.map((p) => {
          const on = selected.has(p.id);
          return (
            <li key={p.id}>
              <button onClick={() => toggle(p.id)} className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${on ? 'bg-club-50 font-semibold text-club-700' : ''}`}>
                <span className={`flex h-5 w-5 items-center justify-center rounded border ${on ? 'border-club-600 bg-club-600 text-white' : 'border-slate-300'}`}>
                  {on && <Check size={14} />}
                </span>
                {p.name}
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </Modal>
  );
}
