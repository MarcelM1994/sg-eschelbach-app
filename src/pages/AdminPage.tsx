import { useState } from 'react';
import { CalendarDays, Download, Instagram, Lock, LogOut, Settings2, Users } from 'lucide-react';
import { effectiveAdminPin, isDemoMode } from '../config';
import type { ClubData } from '../hooks/useClubData';
import { setAdminUnlocked } from '../lib/localPrefs';
import { EventsAdmin } from '../admin/EventsAdmin';
import { PlayersAdmin } from '../admin/PlayersAdmin';
import { ImportAdmin } from '../admin/ImportAdmin';
import { SocialStudio } from '../admin/SocialStudio';
import { AppSetup } from '../admin/AppSetup';

type Tab = 'events' | 'players' | 'import' | 'social' | 'setup';

interface Props {
  data: ClubData;
  unlocked: boolean;
  onUnlock: (v: boolean) => void;
}

export function AdminPage({ data, unlocked, onUnlock }: Props) {
  const [tab, setTab] = useState<Tab>('events');

  if (!unlocked) return <PinGate onSuccess={() => { setAdminUnlocked(true); onUnlock(true); }} />;

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'events', label: 'Termine', icon: <CalendarDays size={16} /> },
    { id: 'players', label: 'Kader', icon: <Users size={16} /> },
    { id: 'import', label: 'Import', icon: <Download size={16} /> },
    { id: 'social', label: 'Social', icon: <Instagram size={16} /> },
    { id: 'setup', label: 'Setup', icon: <Settings2 size={16} /> },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Trainer-Bereich</h1>
        <button
          onClick={() => { setAdminUnlocked(false); onUnlock(false); }}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-200"
        >
          <LogOut size={16} /> Sperren
        </button>
      </div>
      <nav className="mb-4 grid grid-cols-5 gap-1 rounded-xl bg-slate-200/70 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex flex-col items-center gap-0.5 rounded-lg py-2 text-xs font-medium sm:flex-row sm:justify-center sm:gap-1.5 sm:text-sm ${
              tab === t.id ? 'bg-white text-club-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </nav>
      {tab === 'events' && <EventsAdmin data={data} />}
      {tab === 'players' && <PlayersAdmin data={data} />}
      {tab === 'import' && <ImportAdmin data={data} />}
      {tab === 'social' && <SocialStudio data={data} />}
      {tab === 'setup' && <AppSetup />}
    </div>
  );
}

function PinGate({ onSuccess }: { onSuccess: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const noPin = !effectiveAdminPin;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!noPin && pin === effectiveAdminPin) onSuccess();
    else {
      setError(true);
      setPin('');
    }
  }

  return (
    <div className="mx-auto max-w-sm px-4 pt-16">
      <form onSubmit={submit} className="card text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-club-100 text-club-700">
          <Lock size={22} />
        </div>
        <h1 className="mb-1 text-lg font-bold">Trainer-Bereich</h1>
        <p className="mb-4 text-sm text-slate-600">Bitte Admin-PIN eingeben.</p>
        {noPin ? (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Kein Admin-PIN konfiguriert. Bitte <code>VITE_ADMIN_PIN</code> setzen.
          </p>
        ) : (
          <>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => { setPin(e.target.value); setError(false); }}
              className={`input mb-3 text-center text-2xl tracking-[0.5em] ${error ? 'border-red-500' : ''}`}
              placeholder="••••"
            />
            {error && <p className="mb-3 text-sm text-red-600">Falscher PIN</p>}
            <button className="btn-primary w-full">Entsperren</button>
            {isDemoMode && <p className="mt-3 text-xs text-slate-500">Demo-Modus: PIN ist <b>2000</b></p>}
          </>
        )}
      </form>
    </div>
  );
}
