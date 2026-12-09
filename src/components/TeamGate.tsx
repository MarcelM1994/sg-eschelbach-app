import { useEffect, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import * as api from '../lib/api';

const KEY = 'sge-team-code-hash';

/**
 * Team-Zugangscode: Ist im Trainer-Bereich ein Code gesetzt, muss er einmal pro Gerät eingegeben werden.
 * Hinweis: Schutz vor zufälligen Besuchern, kein echter Login.
 */
export function TeamGate({ children }: { children: React.ReactNode }) {
  const stored = localStorage.getItem(KEY);
  const [required, setRequired] = useState<string | null | undefined>(undefined); // undefined = lädt
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    api.fetchSettings()
      .then((s) => setRequired(s.team_code_hash || null))
      .catch(() => setRequired(stored)); // offline / Tabelle fehlt: zuletzt bekannten Stand nutzen
  }, [stored]);

  if (required === undefined) {
    // Bekannte Geräte sofort durchlassen, neue kurz warten
    return stored ? <>{children}</> : <div className="flex min-h-screen items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  }
  if (!required || stored === required || unlocked) return <>{children}</>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const h = await api.hashTeamCode(code);
    if (h === required) {
      localStorage.setItem(KEY, h);
      setUnlocked(true);
    } else {
      setError(true);
      setCode('');
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-club-600 to-club-900 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
        <img src="/icons/wappen.png" alt="Wappen SG 2000 Eschelbach" className="mx-auto mb-3 h-20 w-20 object-contain" />
        <h1 className="text-xl font-bold">SG 2000 Eschelbach<br /><span className="text-base font-semibold text-slate-500">Vereins-App</span></h1>
        <p className="mb-4 mt-1 text-sm text-slate-600">Bitte den Team-Code eingeben. Du bekommst ihn von deinem Trainer.</p>
        <div className="relative mb-3">
          <KeyRound size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            className={`input pl-10 text-center text-lg tracking-widest ${error ? 'border-red-500' : ''}`}
            value={code}
            onChange={(e) => { setCode(e.target.value); setError(false); }}
            autoCapitalize="none"
            autoCorrect="off"
          />
        </div>
        {error && <p className="mb-3 text-sm text-red-600">Falscher Code</p>}
        <button disabled={!code.trim()} className="btn-primary w-full">Weiter</button>
        <p className="mt-3 text-xs text-slate-500">Der Code wird auf diesem Gerät gespeichert.</p>
      </form>
    </div>
  );
}

/** Nach dem Setzen des Codes durch den Trainer: eigenes Gerät gleich freischalten */
export const rememberTeamCodeHash = (h: string | null) => (h ? localStorage.setItem(KEY, h) : localStorage.removeItem(KEY));
