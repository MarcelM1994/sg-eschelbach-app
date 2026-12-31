import { useMemo, useState } from 'react';
import {
  Banknote, CheckCircle2, ChevronDown, CircleSlash, Loader2, Lock, LogOut, Plus, Receipt, Send, Settings2, Trash2, Wallet,
} from 'lucide-react';
import { effectiveAdminPin } from '../config';
import { Segmented } from '../components/Segmented';
import { useToast } from '../components/Toast';
import { FineDialog } from '../kasse/FineDialog';
import { CatalogAdmin } from '../kasse/CatalogAdmin';
import { CashAdmin } from '../kasse/CashAdmin';
import { KasseSettings } from '../kasse/KasseSettings';
import { PendingFines } from '../kasse/PendingFines';
import { SuggestionsAdmin, useSuggestions } from '../kasse/SuggestionsAdmin';
import { kasseTotals, type KasseState } from '../hooks/useKasse';
import * as api from '../lib/api';
import { formatEuro, paypalLink } from '../lib/money';
import { formatDate } from '../lib/time';
import { copyToClipboard } from '../lib/whatsapp';
import type { Attendance, ClubEvent, Fine, Player } from '../lib/types';
import { FINE_STATUS_LABELS } from '../lib/types';

const CASHIER_KEY = 'sge-cashier-unlocked';

interface Props {
  kasse: KasseState;
  players: Player[];
  events: ClubEvent[];
  attendances: Attendance[];
  currentPlayer: Player | null;
  isAdmin: boolean;
  onNeedPlayer: () => void;
}

export function FinesPage({ kasse, players, events, attendances, currentPlayer, isAdmin, onNeedPlayer }: Props) {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem(CASHIER_KEY) === '1');
  const isKassenwart = !!currentPlayer?.is_cashier;
  const cashier = isAdmin || unlocked || isKassenwart;
  const [view, setView] = useState<'me' | 'kasse'>(cashier ? 'kasse' : 'me');
  const setCashier = setUnlocked;
  const totals = kasseTotals(kasse);

  if (kasse.loading) {
    return <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>;
  }

  if (kasse.error) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Strafenkatalog noch nicht eingerichtet.</b> Bitte im Supabase SQL Editor die Datei
          <code className="mx-1">supabase/migrations/002_kasse.sql</code> ausführen.
          <div className="mt-2 text-xs text-amber-700">Fehler: {kasse.error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="card !p-3">
          <div className="text-xs font-medium uppercase text-slate-500">Kassenstand</div>
          <div className="text-2xl font-extrabold text-slate-900">{formatEuro(totals.balance)}</div>
        </div>
        <div className="card !p-3">
          <div className="text-xs font-medium uppercase text-slate-500">Noch offen</div>
          <div className="text-2xl font-extrabold text-club-600">{formatEuro(totals.open)}</div>
        </div>
      </div>

      {cashier && (
        <div className="mb-4">
          <Segmented
            ariaLabel="Ansicht"
            value={view}
            onChange={setView}
            options={[
              { value: 'kasse', label: 'Kassier-Bereich' },
              { value: 'me', label: 'Meine Strafen' },
            ]}
          />
        </div>
      )}

      {cashier && view === 'kasse' ? (
        <CashierArea
          kasse={kasse}
          players={players}
          events={events}
          attendances={attendances}
          onLock={() => {
            sessionStorage.removeItem(CASHIER_KEY);
            setCashier(false);
            setView('me');
          }}
          canLock={!isAdmin && !isKassenwart}
        />
      ) : (
        <>
          <MyFines kasse={kasse} currentPlayer={currentPlayer} onNeedPlayer={onNeedPlayer} />
          <Catalog kasse={kasse} />
          {!cashier && (
            <CashierGate
              cashierPin={kasse.settings.cashier_pin}
              onSuccess={() => {
                sessionStorage.setItem(CASHIER_KEY, '1');
                setCashier(true);
                setView('kasse');
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Spieler-Sicht
// ---------------------------------------------------------------------------
function MyFines({ kasse, currentPlayer, onNeedPlayer }: { kasse: KasseState; currentPlayer: Player | null; onNeedPlayer: () => void }) {
  const toast = useToast();
  const [showHistory, setShowHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!currentPlayer) {
    return (
      <button onClick={onNeedPlayer} className="card mb-4 w-full text-left">
        <div className="font-semibold text-club-700">👋 Wer bist du?</div>
        <div className="text-sm text-slate-600">Wähle deinen Namen, um deine Strafen zu sehen und zu bezahlen.</div>
      </button>
    );
  }
  const mine = kasse.fines.filter((f) => f.player_id === currentPlayer.id);
  const open = mine.filter((f) => f.status === 'OPEN');
  const reported = mine.filter((f) => f.status === 'REPORTED');
  const done = mine.filter((f) => f.status === 'PAID' || f.status === 'WAIVED');
  const openSum = open.reduce((s, f) => s + f.amount_cents, 0);
  const paypal = kasse.settings.paypal_me;

  async function reportPaid() {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await Promise.all(open.map((f) => api.updateFine({ id: f.id, status: 'REPORTED', paid_method: 'PAYPAL', reported_at: now })));
      await kasse.reload();
      toast('Danke! Der Kassier bestätigt die Zahlung.');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mb-4">
      <h2 className="mb-3 flex items-center gap-2 font-bold"><Receipt size={18} className="text-club-600" /> Meine Strafen</h2>
      {open.length === 0 && reported.length === 0 ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800">Alles bezahlt – weiter so! 🎉</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {[...open, ...reported].map((f) => <FineRow key={f.id} fine={f} />)}
          </ul>
          {open.length > 0 && (
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Offen</span>
                <span className="text-lg font-extrabold">{formatEuro(openSum)}</span>
              </div>
              {paypal ? (
                <>
                  <a
                    href={paypalLink(paypal, openSum)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn w-full bg-[#0070ba] text-white hover:bg-[#005ea6]"
                  >
                    <Wallet size={18} /> {formatEuro(openSum)} mit PayPal bezahlen
                  </a>
                  <button disabled={busy} onClick={reportPaid} className="btn-secondary w-full">
                    <CheckCircle2 size={16} /> Ich habe per PayPal bezahlt
                  </button>
                  <p className="text-xs text-slate-500">
                    Bitte bei PayPal „Freunde & Familie“ wählen. Barzahlung geht auch – der Kassier trägt sie dann ein.
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-500">Bezahlung bar beim Kassier. (PayPal ist noch nicht eingerichtet.)</p>
              )}
            </div>
          )}
          {reported.length > 0 && open.length === 0 && (
            <p className="mt-3 text-xs text-slate-500">Deine PayPal-Zahlung wurde gemeldet und wird vom Kassier bestätigt.</p>
          )}
        </>
      )}
      {done.length > 0 && (
        <>
          <button onClick={() => setShowHistory((v) => !v)} className="mt-3 flex items-center gap-1 text-sm text-slate-500">
            Erledigte Strafen ({done.length}) <ChevronDown size={14} className={showHistory ? 'rotate-180' : ''} />
          </button>
          {showHistory && <ul className="mt-1 divide-y divide-slate-100">{done.map((f) => <FineRow key={f.id} fine={f} />)}</ul>}
        </>
      )}
    </section>
  );
}

function StatusBadge({ fine }: { fine: Fine }) {
  const cls = {
    OPEN: 'bg-red-100 text-red-700',
    REPORTED: 'bg-amber-100 text-amber-800',
    PAID: 'bg-emerald-100 text-emerald-800',
    WAIVED: 'bg-slate-200 text-slate-700',
  }[fine.status];
  const label = fine.status === 'PAID' && fine.paid_method
    ? `Bezahlt (${fine.paid_method === 'CASH' ? 'bar' : 'PayPal'})`
    : FINE_STATUS_LABELS[fine.status];
  return <span className={`badge ${cls}`}>{label}</span>;
}

function FineRow({ fine, playerName, actions }: { fine: Fine; playerName?: string; actions?: React.ReactNode }) {
  return (
    <li className="py-2.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {playerName && <div className="text-sm font-semibold text-slate-900">{playerName}</div>}
          <div className={playerName ? 'text-sm text-slate-700' : 'font-medium text-slate-900'}>{fine.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            {formatDate(fine.fine_date + 'T12:00:00Z')} <StatusBadge fine={fine} />
            {fine.note && <span>· {fine.note}</span>}
          </div>
        </div>
        <div className="shrink-0 font-bold tabular-nums">{formatEuro(fine.amount_cents)}</div>
      </div>
      {actions && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
    </li>
  );
}

function Catalog({ kasse }: { kasse: KasseState }) {
  const [open, setOpen] = useState(false);
  const items = kasse.catalog.filter((c) => c.is_active);
  return (
    <section className="card mb-4">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 font-bold">
        <Banknote size={18} className="text-club-600" /> Strafenkatalog
        <span className="text-sm font-normal text-slate-500">({items.length})</span>
        <ChevronDown size={18} className={`ml-auto text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="mt-2 divide-y divide-slate-100">
          {items.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>{c.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">{formatEuro(c.amount_cents)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CashierGate({ cashierPin, onSuccess }: { cashierPin?: string; onSuccess: () => void }) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="mx-auto flex items-center gap-1.5 text-sm text-slate-500 underline">
        <Lock size={14} /> Kassier-Bereich
      </button>
    );
  }
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if ((effectiveAdminPin && pin === effectiveAdminPin) || (cashierPin && pin === cashierPin)) onSuccess();
        else { setError(true); setPin(''); }
      }}
    >
      <label className="label">Kassier- oder Trainer-PIN</label>
      <div className="flex gap-2">
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          className={`input ${error ? 'border-red-500' : ''}`}
          value={pin}
          onChange={(e) => { setPin(e.target.value); setError(false); }}
        />
        <button className="btn-primary">Öffnen</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">Falscher PIN</p>}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Kassier-Sicht
// ---------------------------------------------------------------------------
type CashierTab = 'fines' | 'suggest' | 'players' | 'cash' | 'catalog' | 'settings';

function CashierArea({ kasse, players, events, attendances, onLock, canLock }: {
  kasse: KasseState; players: Player[]; events: ClubEvent[]; attendances: Attendance[]; onLock: () => void; canLock: boolean;
}) {
  const suggestions = useSuggestions(kasse, events, players, attendances);
  const toast = useToast();
  const [tab, setTab] = useState<CashierTab>('fines');
  const [filter, setFilter] = useState<'OPEN' | 'REPORTED' | 'ALL'>('OPEN');
  const [playerFilter, setPlayerFilter] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const playerById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const reportedCount = kasse.fines.filter((f) => f.status === 'REPORTED').length;

  const list = kasse.fines.filter((f) => {
    if (playerFilter && f.player_id !== playerFilter) return false;
    if (filter === 'OPEN') return f.status === 'OPEN' || f.status === 'REPORTED';
    if (filter === 'REPORTED') return f.status === 'REPORTED';
    return true;
  });

  async function act(fine: Fine, patch: Partial<Fine>, msg: string) {
    try {
      await api.updateFine({ id: fine.id, ...patch });
      await kasse.reload();
      toast(msg);
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  async function remove(fine: Fine) {
    if (!confirm(`Strafe „${fine.title}“ wirklich löschen?`)) return;
    try {
      await api.deleteFine(fine.id);
      await kasse.reload();
      toast('Strafe gelöscht');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  async function shareFine(fine: Fine) {
    const p = playerById.get(fine.player_id);
    const openSum = kasse.fines
      .filter((f) => f.player_id === fine.player_id && f.status === 'OPEN')
      .reduce((s, f) => s + f.amount_cents, 0);
    const lines = [
      `💸 Hallo ${p?.name.split(' ')[0] ?? ''}, du hast eine neue Strafe:`,
      `*${fine.title}* – ${formatEuro(fine.amount_cents)}`,
      `Insgesamt offen: *${formatEuro(openSum)}*`,
    ];
    if (kasse.settings.paypal_me) lines.push('', `Direkt bezahlen: ${paypalLink(kasse.settings.paypal_me, openSum)}`);
    lines.push('', `Details in der App unter „Strafen“: ${window.location.origin}/#/strafen`);
    const text = lines.join('\n');
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch { /* abgebrochen → kopieren */ }
    }
    await copyToClipboard(text);
    toast('Nachricht kopiert – in WhatsApp einfügen');
  }

  const now = () => new Date().toISOString();
  const tabs: { id: CashierTab; label: string }[] = [
    { id: 'fines', label: reportedCount ? `Strafen (${reportedCount})` : 'Strafen' },
    { id: 'suggest', label: suggestions.list.length ? `Vorschläge (${suggestions.list.length})` : 'Vorschläge' },
    { id: 'players', label: 'Spieler' },
    { id: 'cash', label: 'Kasse' },
    { id: 'catalog', label: 'Katalog' },
    { id: 'settings', label: 'Setup' },
  ];

  return (
    <div>
      <nav className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-200/70 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium ${tab === t.id ? 'bg-white text-club-700 shadow-sm' : 'text-slate-600'}`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'fines' && (
        <>
          <PendingFines />
          <button onClick={() => setCreating(true)} className="btn-primary mb-3 w-full">
            <Plus size={18} /> Strafe eintragen
          </button>
          <div className="mb-3">
            <Segmented
              ariaLabel="Filter"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'OPEN', label: 'Offen' },
                { value: 'REPORTED', label: `PayPal gemeldet${reportedCount ? ` (${reportedCount})` : ''}` },
                { value: 'ALL', label: 'Alle' },
              ]}
            />
          </div>
          {playerFilter && (
            <button onClick={() => setPlayerFilter(null)} className="mb-2 badge bg-club-100 text-club-700">
              {playerById.get(playerFilter)?.name} ✕
            </button>
          )}
          {list.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Keine Strafen in dieser Ansicht.</p>
          ) : (
            <ul className="card divide-y divide-slate-100 !py-1">
              {list.map((f) => (
                <FineRow
                  key={f.id}
                  fine={f}
                  playerName={playerById.get(f.player_id)?.name ?? 'Unbekannt'}
                  actions={
                    <>
                      {(f.status === 'OPEN' || f.status === 'REPORTED') && (
                        <>
                          <SmallBtn onClick={() => act(f, { status: 'PAID', paid_method: 'CASH', paid_at: now() }, 'Als bar bezahlt markiert')} cls="bg-emerald-600 text-white">
                            <Banknote size={14} /> Bar erhalten
                          </SmallBtn>
                          <SmallBtn onClick={() => act(f, { status: 'PAID', paid_method: 'PAYPAL', paid_at: now() }, 'PayPal-Zahlung bestätigt')} cls={f.status === 'REPORTED' ? 'bg-[#0070ba] text-white' : 'border border-slate-300 text-slate-700'}>
                            <Wallet size={14} /> PayPal erhalten
                          </SmallBtn>
                          <SmallBtn onClick={() => shareFine(f)} cls="border border-emerald-300 text-emerald-800">
                            <Send size={14} /> Info senden
                          </SmallBtn>
                          <SmallBtn onClick={() => act(f, { status: 'WAIVED', paid_at: now() }, 'Strafe erlassen')} cls="border border-slate-300 text-slate-600">
                            <CircleSlash size={14} /> Erlassen
                          </SmallBtn>
                        </>
                      )}
                      {(f.status === 'PAID' || f.status === 'WAIVED') && (
                        <SmallBtn onClick={() => act(f, { status: 'OPEN', paid_method: null, paid_at: null, reported_at: null }, 'Wieder auf offen gesetzt')} cls="border border-slate-300 text-slate-600">
                          Wieder öffnen
                        </SmallBtn>
                      )}
                      <SmallBtn onClick={() => remove(f)} cls="text-red-600">
                        <Trash2 size={14} />
                      </SmallBtn>
                    </>
                  }
                />
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'players' && (
        <PlayerTotals kasse={kasse} players={players} onPick={(id) => { setPlayerFilter(id); setFilter('ALL'); setTab('fines'); }} />
      )}
      {tab === 'suggest' && <SuggestionsAdmin kasse={kasse} s={suggestions} />}
      {tab === 'cash' && <CashAdmin kasse={kasse} />}
      {tab === 'catalog' && <CatalogAdmin kasse={kasse} />}
      {tab === 'settings' && <KasseSettings kasse={kasse} />}

      {canLock && (
        <button onClick={onLock} className="mx-auto mt-6 flex items-center gap-1.5 text-sm text-slate-500">
          <LogOut size={14} /> Kassier-Bereich sperren
        </button>
      )}
      {tab === 'settings' && !canLock && (
        <p className="mt-4 flex items-center justify-center gap-1 text-xs text-slate-500"><Settings2 size={12} /> Du hast als Trainer oder Kassenwart automatisch Kassier-Rechte.</p>
      )}

      {creating && (
        <FineDialog
          kasse={kasse}
          players={players}
          onClose={() => setCreating(false)}
          onSaved={(n) => { setCreating(false); setFilter('OPEN'); toast(n === 1 ? 'Strafe eingetragen' : `${n} Strafen eingetragen`); }}
        />
      )}
    </div>
  );
}

function SmallBtn({ onClick, cls, children }: { onClick: () => void; cls: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold active:scale-95 ${cls}`}>
      {children}
    </button>
  );
}

function PlayerTotals({ kasse, players, onPick }: { kasse: KasseState; players: Player[]; onPick: (id: string) => void }) {
  const rows = players
    .map((p) => {
      const f = kasse.fines.filter((x) => x.player_id === p.id);
      const sum = (pred: (x: Fine) => boolean) => f.filter(pred).reduce((s, x) => s + x.amount_cents, 0);
      return {
        p,
        open: sum((x) => x.status === 'OPEN' || x.status === 'REPORTED'),
        paid: sum((x) => x.status === 'PAID'),
        count: f.length,
      };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.open - a.open || b.paid - a.paid);
  if (!rows.length) return <p className="py-8 text-center text-sm text-slate-500">Noch keine Strafen vergeben.</p>;
  return (
    <ul className="card divide-y divide-slate-100 !py-1">
      {rows.map((r) => (
        <li key={r.p.id}>
          <button onClick={() => onPick(r.p.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
            <span className="min-w-0 flex-1 truncate font-medium">{r.p.name}</span>
            <span className="text-xs text-slate-500">{r.count}×</span>
            <span className="w-20 text-right text-xs text-emerald-700">{formatEuro(r.paid)}</span>
            <span className={`w-20 text-right font-bold tabular-nums ${r.open ? 'text-club-600' : 'text-slate-400'}`}>{formatEuro(r.open)}</span>
          </button>
        </li>
      ))}
      <li className="flex justify-end gap-3 py-1.5 text-[11px] uppercase text-slate-400">
        <span className="w-20 text-right">bezahlt</span><span className="w-20 text-right">offen</span>
      </li>
    </ul>
  );
}
