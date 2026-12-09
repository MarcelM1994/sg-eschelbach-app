import { useState } from 'react';
import { Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react';
import { useToast } from '../components/Toast';
import type { KasseState } from '../hooks/useKasse';
import * as api from '../lib/api';
import { formatEuro, parseEuro } from '../lib/money';
import type { FineCatalogItem } from '../lib/types';

export function CatalogAdmin({ kasse }: { kasse: KasseState }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [editing, setEditing] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, msg: string) {
    try {
      await fn();
      await kasse.reload();
      toast(msg);
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  const cents = parseEuro(amount);
  return (
    <div className="space-y-3">
      <form
        className="card space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || cents == null) return;
          const sort = Math.max(0, ...kasse.catalog.map((c) => c.sort)) + 1;
          void run(() => api.saveCatalogItem({ name: name.trim(), amount_cents: cents, sort, is_active: true }), 'Strafe angelegt').then(() => {
            setName('');
            setAmount('');
          });
        }}
      >
        <div className="font-semibold">Neue Strafe im Katalog</div>
        <input className="input" placeholder="Bezeichnung" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="flex gap-2">
          <input className="input" inputMode="decimal" placeholder="Betrag, z. B. 2,50" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button disabled={!name.trim() || cents == null} className="btn-primary shrink-0"><Plus size={16} /> Anlegen</button>
        </div>
      </form>
      <ul className="card divide-y divide-slate-100 !py-1">
        {kasse.catalog.map((c) =>
          editing === c.id ? (
            <EditRow key={c.id} item={c} onDone={() => setEditing(null)} onSave={(patch) => run(() => api.saveCatalogItem({ id: c.id, ...patch }), 'Gespeichert').then(() => setEditing(null))} />
          ) : (
            <li key={c.id} className={`flex items-center gap-2 py-2 text-sm ${c.is_active ? '' : 'opacity-50'}`}>
              <button onClick={() => setEditing(c.id)} className="min-w-0 flex-1 text-left">{c.name}</button>
              <span className="font-semibold tabular-nums">{formatEuro(c.amount_cents)}</span>
              <button
                title={c.is_active ? 'Ausblenden' : 'Einblenden'}
                onClick={() => run(() => api.saveCatalogItem({ id: c.id, is_active: !c.is_active }), c.is_active ? 'Ausgeblendet' : 'Eingeblendet')}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
              >
                {c.is_active ? <Eye size={16} /> : <EyeOff size={16} />}
              </button>
              <button
                title="Löschen"
                onClick={() => confirm(`„${c.name}“ aus dem Katalog löschen? Bereits vergebene Strafen bleiben erhalten.`) && run(() => api.deleteCatalogItem(c.id), 'Gelöscht')}
                className="rounded p-1.5 text-red-600 hover:bg-red-50"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ),
        )}
      </ul>
      <p className="text-xs text-slate-500">Tipp: Auf eine Bezeichnung tippen, um Name oder Betrag zu ändern.</p>
    </div>
  );
}

function EditRow({ item, onSave, onDone }: { item: FineCatalogItem; onSave: (p: Partial<FineCatalogItem>) => void; onDone: () => void }) {
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState((item.amount_cents / 100).toFixed(2).replace('.', ','));
  const cents = parseEuro(amount);
  return (
    <li className="space-y-2 py-2">
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex gap-2">
        <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button disabled={!name.trim() || cents == null} onClick={() => onSave({ name: name.trim(), amount_cents: cents! })} className="btn-primary shrink-0"><Save size={16} /></button>
        <button onClick={onDone} className="btn-secondary shrink-0">✕</button>
      </div>
    </li>
  );
}
