import { useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Trash2 } from 'lucide-react';
import { useToast } from '../components/Toast';
import { Segmented } from '../components/Segmented';
import { kasseTotals, type KasseState } from '../hooks/useKasse';
import * as api from '../lib/api';
import { formatEuro, parseEuro } from '../lib/money';
import { formatDate, todayBerlin } from '../lib/time';

export function CashAdmin({ kasse }: { kasse: KasseState }) {
  const toast = useToast();
  const t = kasseTotals(kasse);
  const [kind, setKind] = useState<'IN' | 'OUT'>('OUT');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayBerlin());
  const cents = parseEuro(amount);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || cents == null) return;
    try {
      await api.saveTransaction({ kind, title: title.trim(), amount_cents: cents, tx_date: date });
      await kasse.reload();
      setTitle('');
      setAmount('');
      toast('Gebucht');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  async function remove(id: string) {
    if (!confirm('Buchung löschen?')) return;
    try {
      await api.deleteTransaction(id);
      await kasse.reload();
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  return (
    <div className="space-y-3">
      <div className="card text-sm">
        <Line label="Bezahlte Strafen" value={t.paidFines} />
        <Line label="Sonstige Einnahmen" value={t.income} />
        <Line label="Ausgaben" value={-t.expenses} />
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
          <span>Kassenstand</span><span>{formatEuro(t.balance)}</span>
        </div>
        <div className="mt-1 flex justify-between text-slate-500">
          <span>Noch offene Strafen</span><span>{formatEuro(t.open)}</span>
        </div>
      </div>

      <form onSubmit={add} className="card space-y-2">
        <div className="font-semibold">Buchung erfassen</div>
        <Segmented ariaLabel="Art" value={kind} onChange={setKind} options={[{ value: 'OUT', label: 'Ausgabe' }, { value: 'IN', label: 'Einnahme' }]} />
        <input className="input" placeholder={kind === 'OUT' ? 'z. B. Kasten Bier nach dem Spiel' : 'z. B. Startbestand, Spende'} value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <input className="input" inputMode="decimal" placeholder="Betrag €" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button disabled={!title.trim() || cents == null} className="btn-primary w-full">Buchen</button>
      </form>

      {kasse.transactions.length > 0 && (
        <ul className="card divide-y divide-slate-100 !py-1">
          {kasse.transactions.map((tx) => (
            <li key={tx.id} className="flex items-center gap-2 py-2 text-sm">
              {tx.kind === 'IN' ? <ArrowDownCircle size={18} className="text-emerald-600" /> : <ArrowUpCircle size={18} className="text-red-600" />}
              <div className="min-w-0 flex-1">
                <div className="truncate">{tx.title}</div>
                <div className="text-xs text-slate-500">{formatDate(tx.tx_date + 'T12:00:00Z')}</div>
              </div>
              <span className={`font-semibold tabular-nums ${tx.kind === 'IN' ? 'text-emerald-700' : 'text-red-700'}`}>
                {tx.kind === 'IN' ? '+' : '−'}{formatEuro(tx.amount_cents)}
              </span>
              <button onClick={() => remove(tx.id)} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums">{formatEuro(value)}</span>
    </div>
  );
}
