import { useEffect, useMemo, useState } from 'react';
import { Check, Lightbulb, X } from 'lucide-react';
import { useToast } from '../components/Toast';
import type { KasseState } from '../hooks/useKasse';
import * as api from '../lib/api';
import { formatEuro } from '../lib/money';
import { buildSuggestions } from '../lib/suggestions';
import { formatDate, formatTime, formatWeekday } from '../lib/time';
import type { Attendance, ClubEvent, Player } from '../lib/types';

export function useSuggestions(kasse: KasseState, events: ClubEvent[], players: Player[], attendances: Attendance[]) {
  const [dismissals, setDismissals] = useState<{ event_id: string; player_id: string }[] | null>(null);
  const reloadDismissals = () => api.fetchDismissals().then(setDismissals).catch(() => setDismissals(null));
  useEffect(() => { void reloadDismissals(); }, []);
  const list = useMemo(
    () =>
      dismissals == null
        ? []
        : buildSuggestions({
            events, players, attendances, fines: kasse.fines, catalog: kasse.catalog, dismissals,
            from: kasse.settings.fine_suggestions_from,
          }),
    [events, players, attendances, kasse.fines, kasse.catalog, kasse.settings, dismissals],
  );
  return { list, available: dismissals != null, reloadDismissals };
}

export function SuggestionsAdmin({ kasse, s }: { kasse: KasseState; s: ReturnType<typeof useSuggestions> }) {
  const toast = useToast();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const chosen = s.list.filter((x) => sel.has(x.key));

  if (!s.available) {
    return <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Für Vorschläge bitte das SQL-Update <code>004_push_vorschlaege.sql</code> ausführen.</p>;
  }
  if (!s.list.length) {
    return <p className="py-8 text-center text-sm text-slate-500">Keine offenen Vorschläge. 👍</p>;
  }

  async function apply() {
    setBusy(true);
    try {
      await api.createFines(chosen.map((x) => ({
        player_id: x.player.id, catalog_id: x.item.id, title: x.item.name, amount_cents: x.item.amount_cents,
        note: `${x.event.event_type === 'TRAINING' ? 'Training' : x.event.title} ${formatDate(x.event.starts_at)}`,
        fine_date: x.event.starts_at.slice(0, 10), event_id: x.event.id,
      })));
      await kasse.reload();
      setSel(new Set());
      toast(`${chosen.length} Strafe(n) eingetragen`);
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    } finally { setBusy(false); }
  }

  async function dismiss() {
    setBusy(true);
    try {
      await api.dismissSuggestions(chosen.map((x) => ({ event_id: x.event.id, player_id: x.player.id })));
      await s.reloadDismissals();
      setSel(new Set());
      toast('Verworfen');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    } finally { setBusy(false); }
  }

  const groups = new Map<string, typeof s.list>();
  for (const x of s.list) groups.set(x.event.id, [...(groups.get(x.event.id) ?? []), x]);

  return (
    <div>
      <p className="mb-3 flex gap-2 text-sm text-slate-600">
        <Lightbulb size={18} className="shrink-0 text-amber-500" />
        Aus vergangenen Terminen: wer beim Training ohne Rückmeldung gefehlt hat und wessen Rückmeldung der Trainer korrigieren musste. Bitte prüfen, dann eintragen oder verwerfen.
      </p>
      <div className="space-y-3">
        {[...groups.values()].map((items) => {
          const e = items[0].event;
          const allOn = items.every((x) => sel.has(x.key));
          return (
            <section key={e.id} className="card !p-0">
              <button
                onClick={() => setSel((cur) => { const n = new Set(cur); items.forEach((x) => (allOn ? n.delete(x.key) : n.add(x.key))); return n; })}
                className="flex w-full items-center justify-between border-b border-slate-100 px-4 py-2 text-left text-sm font-semibold"
              >
                {e.event_type === 'TRAINING' ? 'Training' : e.title} · {formatWeekday(e.starts_at)} {formatDate(e.starts_at)}, {formatTime(e.starts_at)}
                <span className="text-xs font-normal text-club-600">{allOn ? 'keine' : 'alle'} auswählen</span>
              </button>
              <ul className="divide-y divide-slate-100">
                {items.map((x) => {
                  const on = sel.has(x.key);
                  return (
                    <li key={x.key}>
                      <button
                        onClick={() => setSel((cur) => { const n = new Set(cur); if (on) n.delete(x.key); else n.add(x.key); return n; })}
                        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm ${on ? 'bg-club-50' : ''}`}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? 'border-club-600 bg-club-600 text-white' : 'border-slate-300'}`}>
                          {on && <Check size={14} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{x.player.name}</span>
                          <span className="block text-xs text-slate-500">{x.item.name} · {x.why}</span>
                        </span>
                        <span className="font-semibold tabular-nums">{formatEuro(x.item.amount_cents)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="sticky bottom-20 mt-3 flex gap-2 rounded-2xl bg-white/90 p-2 shadow-lg backdrop-blur">
        <button disabled={busy || !chosen.length} onClick={apply} className="btn-primary flex-1">
          <Check size={16} /> {chosen.length || ''} eintragen{chosen.length ? ` (${formatEuro(chosen.reduce((s2, x) => s2 + x.item.amount_cents, 0))})` : ''}
        </button>
        <button disabled={busy || !chosen.length} onClick={dismiss} className="btn-secondary"><X size={16} /> Verwerfen</button>
      </div>
    </div>
  );
}
