import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Eye, EyeOff, Loader2, LogOut } from 'lucide-react';
import { isDemoMode } from '../config';
import { PrivacyPage } from '../pages/PrivacyPage';
import * as auth from '../lib/auth';
import { disablePush } from '../lib/push';
import { supabase } from '../lib/supabase';
import type { Player, PlayerRole, Squad, StaffFunction } from '../lib/types';
import { SQUADS } from '../lib/types';
import { RoleFields } from './RoleFields';

interface AuthState {
  /** Spieler des angemeldeten Kontos (im Demo-Modus null) */
  player: Player | null;
  email: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({ player: null, email: null, signOut: async () => {} });
export { PasswordInput };
export const useAuth = () => useContext(AuthContext);

const KNOWN_KEY = 'sge-known-device';

type Phase = 'loading' | 'signed-out' | 'recovery' | 'join' | 'inactive' | 'ready' | 'error';

/**
 * Zugang zur App: Anmeldung mit E-Mail und Passwort. Neue Spieler registrieren sich selbst
 * und legen dabei ihren Namen an. Im Demo-Modus (ohne Supabase) wird alles durchgelassen.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  if (isDemoMode || !supabase) return <>{children}</>;
  return <RealAuthGate>{children}</RealAuthGate>;
}

function RealAuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [player, setPlayer] = useState<Player | null>(null);
  const [inviteCode] = useState(auth.readInviteCode);
  const [loadError, setLoadError] = useState('');
  const [joinError, setJoinError] = useState('');
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const resolve = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) {
      setPlayer(null);
      setPhase('signed-out');
      return;
    }
    try {
      const me = await auth.fetchMyPlayer(s.user.id);
      setPlayer(me);
      if (me) localStorage.setItem(KNOWN_KEY, '1');
      setPhase(!me ? 'join' : me.is_active ? 'ready' : 'inactive');
    } catch (err) {
      setLoadError(auth.authError(err));
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    let recovery = window.location.hash.includes('type=recovery');
    void supabase!.auth.getSession().then(({ data }) => {
      if (!recovery) void resolve(data.session);
    });
    const { data: sub } = supabase!.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') {
        recovery = true;
        setSession(s);
        setPhase('recovery');
      } else if (event === 'SIGNED_OUT') {
        // asynchron, damit kein Supabase-Aufruf innerhalb des Callbacks blockiert
        setTimeout(() => void resolve(null), 0);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [resolve]);

  const signOut = async () => {
    // Push-Abo dieses Geräts löschen, sonst bekäme der nächste Nutzer die Nachrichten des alten
    await disablePush().catch(() => {});
    await auth.signOut().catch(() => {});
    void resolve(null);
  };

  if (phase === 'ready' && player) {
    return <AuthContext.Provider value={{ player, email: session?.user.email ?? null, signOut }}>{children}</AuthContext.Provider>;
  }

  // Datenschutzhinweise auch ohne Anmeldung lesbar
  if (hash.startsWith('#/datenschutz')) {
    return (
      <div className="min-h-screen bg-[#FBF8F6] pb-8">
        <PrivacyPage />
        <div className="mx-auto max-w-3xl px-4"><button onClick={() => window.history.back()} className="btn-secondary w-full">Zurück</button></div>
      </div>
    );
  }

  return (
    <Shell>
      {phase === 'loading' && <Loader2 className="mx-auto animate-spin text-slate-400" />}
      {phase === 'signed-out' && <SignedOut inviteCode={inviteCode} onDone={(err) => { setJoinError(err ?? ''); void supabase!.auth.getSession().then(({ data }) => resolve(data.session)); }} />}
      {phase === 'recovery' && <NewPassword onDone={() => { window.history.replaceState(null, '', '/'); void resolve(session); }} />}
      {phase === 'join' && session && <JoinForm email={session.user.email ?? ''} inviteCode={inviteCode} initialError={joinError} onJoined={(p) => { localStorage.setItem(KNOWN_KEY, '1'); setPlayer(p); setPhase('ready'); }} onSignOut={signOut} />}
      {phase === 'inactive' && (
        <div className="space-y-3 text-sm text-slate-600">
          <p>Dein Zugang ist zurzeit <b>deaktiviert</b>. Bitte wende dich an deinen Trainer.</p>
          <SignOutButton onClick={signOut} />
        </div>
      )}
      {phase === 'error' && (
        <div className="space-y-3 text-sm">
          <p className="text-red-600">{loadError}</p>
          <button className="btn-primary w-full" onClick={() => { setPhase('loading'); void supabase!.auth.getSession().then(({ data }) => resolve(data.session)); }}>Nochmal versuchen</button>
          <SignOutButton onClick={signOut} />
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-club-600 to-club-900 px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 text-center">
          <img src="/icons/wappen.png" alt="Wappen SG 2000 Eschelbach" className="mx-auto mb-2 h-20 w-20 object-contain" />
          <h1 className="text-xl font-bold">SG 2000 Eschelbach</h1>
          <div className="text-sm font-semibold text-slate-500">Vereins-App</div>
        </div>
        {children}
      </div>
    </div>
  );
}

function SignOutButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-center gap-1.5 text-sm text-slate-500 underline">
      <LogOut size={14} /> Abmelden
    </button>
  );
}

function ErrorText({ text }: { text: string }) {
  return text ? <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{text}</p> : null;
}

function PasswordInput({ value, onChange, autoComplete, placeholder }: { value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        className="input pr-10"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
      />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400" aria-label={show ? 'Passwort verbergen' : 'Passwort anzeigen'}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Anmelden / Registrieren
// ---------------------------------------------------------------------------
function SignedOut({ inviteCode, onDone }: { inviteCode: string; onDone: (joinError?: string) => void }) {
  // Mit Einladungslink startet man bei der Registrierung – außer auf Geräten, auf denen schon jemand angemeldet war
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(inviteCode && !localStorage.getItem(KNOWN_KEY) ? 'register' : 'login');
  return (
    <div className="space-y-4">
      {mode !== 'reset' && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
          {(['login', 'register'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded-lg py-2 ${mode === m ? 'bg-white text-club-700 shadow-sm' : 'text-slate-500'}`}>
              {m === 'login' ? 'Anmelden' : 'Registrieren'}
            </button>
          ))}
        </div>
      )}
      {mode === 'login' && <LoginForm onDone={onDone} onForgot={() => setMode('reset')} />}
      {mode === 'register' && <RegisterForm inviteCode={inviteCode} onDone={onDone} />}
      {mode === 'reset' && <ResetForm onBack={() => setMode('login')} />}
    </div>
  );
}

function LoginForm({ onDone, onForgot }: { onDone: () => void; onForgot: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await auth.signIn(email, password);
      onDone();
    } catch (err) {
      setError(auth.authError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label">E-Mail</label>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" required />
      </div>
      <div>
        <label className="label">Passwort</label>
        <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" />
      </div>
      <ErrorText text={error} />
      <button disabled={busy} className="btn-primary w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Anmelden'}</button>
      <button type="button" onClick={onForgot} className="w-full text-center text-sm text-slate-500 underline">Passwort vergessen?</button>
      <p className="text-center text-xs text-slate-500">Du bleibst auf diesem Gerät angemeldet.</p>
    </form>
  );
}

function ProfileFields({ name, setName, squads, setSquads, role, setRole, fn, setFn }: {
  name: string; setName: (v: string) => void;
  squads: Squad[]; setSquads: (v: Squad[]) => void;
  role: PlayerRole; setRole: (v: PlayerRole) => void;
  fn: StaffFunction | null; setFn: (v: StaffFunction | null) => void;
}) {
  const toggle = (s: Squad) => setSquads(squads.includes(s) ? squads.filter((x) => x !== s) : SQUADS.filter((x) => x === s || squads.includes(x)));
  return (
    <>
      <div>
        <label className="label">Vor- und Nachname</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="z. B. Max Mustermann" required />
      </div>
      <div>
        <label className="label">Mannschaft</label>
        <div className="flex gap-2">
          {SQUADS.map((s) => (
            <button type="button" key={s} onClick={() => toggle(s)}
              className={`flex-1 rounded-xl border px-2 py-2 text-sm font-medium ${squads.includes(s) ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-300 text-slate-600'}`}>
              {s}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">Beide antippen, wenn du in beiden Mannschaften spielst.</p>
      </div>
      <RoleFields role={role} setRole={setRole} fn={fn} setFn={setFn} />
    </>
  );
}

function useCodeRequired() {
  const [required, setRequired] = useState(true);
  useEffect(() => { void auth.teamCodeRequired().then(setRequired); }, []);
  return required;
}

function CodeField({ code, setCode, fromLink }: { code: string; setCode: (v: string) => void; fromLink: boolean }) {
  if (fromLink) return <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">✓ Einladung erkannt</p>;
  return (
    <div>
      <label className="label">Team-Code</label>
      <input className="input" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" required />
      <p className="mt-1 text-xs text-slate-500">Steht im Einladungslink aus der Mannschaftsgruppe.</p>
    </div>
  );
}

function RegisterForm({ inviteCode, onDone }: { inviteCode: string; onDone: (joinError?: string) => void }) {
  const pending = auth.loadPendingProfile();
  const codeRequired = useCodeRequired();
  const [name, setName] = useState(pending?.name ?? '');
  const [squads, setSquads] = useState<Squad[]>(pending?.squads ?? ['1. Mannschaft']);
  const [role, setRole] = useState<PlayerRole>(pending?.role === 'GK' || pending?.role === 'STAFF' ? pending.role : 'FIELD');
  const [fn, setFn] = useState<StaffFunction | null>(pending?.fn ?? null);
  const [code, setCode] = useState(inviteCode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkMail, setCheckMail] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().split(/\s+/).length < 2) return setError('Bitte Vor- und Nachnamen angeben.');
    if (!squads.length) return setError('Bitte mindestens eine Mannschaft auswählen.');
    if (role === 'STAFF' && !fn) return setError('Bitte deine Funktion auswählen (z. B. Betreuer oder Verantwortlicher).');
    if (password.length < 8) return setError('Das Passwort ist zu kurz (mindestens 8 Zeichen).');
    setBusy(true);
    setError('');
    const profile = { name: name.trim().replace(/\s+/g, ' '), role, fn, squads };
    try {
      auth.savePendingProfile(profile);
      const hasSession = await auth.signUp(email, password);
      if (!hasSession) {
        setCheckMail(true);
        return;
      }
      try {
        await auth.joinTeam({ ...profile, code });
        auth.clearPendingProfile();
        auth.clearInviteCode();
        onDone();
      } catch (err) {
        // Konto ist angelegt; der Team-Beitritt kann im nächsten Schritt korrigiert werden
        onDone(auth.authError(err));
      }
    } catch (err) {
      setError(auth.authError(err));
    } finally {
      setBusy(false);
    }
  }

  if (checkMail) {
    return (
      <div className="space-y-2 text-sm text-slate-700">
        <p className="font-semibold">Fast geschafft!</p>
        <p>Wir haben dir eine E-Mail an <b>{email}</b> geschickt. Tippe auf den Link darin und melde dich danach hier an.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <ProfileFields name={name} setName={setName} squads={squads} setSquads={setSquads} role={role} setRole={setRole} fn={fn} setFn={setFn} />
      <div>
        <label className="label">E-Mail</label>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" required />
      </div>
      <div>
        <label className="label">Passwort</label>
        <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" placeholder="mindestens 8 Zeichen" />
      </div>
      {codeRequired && <CodeField code={code} setCode={setCode} fromLink={!!inviteCode} />}
      <ErrorText text={error} />
      <button disabled={busy} className="btn-primary w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Konto erstellen'}</button>
      <p className="text-center text-xs text-slate-500">
        Dein Name ist für Mitspieler und Trainer sichtbar, deine E-Mail nicht. <a href="#/datenschutz" className="underline">Datenschutz</a>
      </p>
    </form>
  );
}

function ResetForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await auth.sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(auth.authError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="font-semibold">Passwort zurücksetzen</p>
      {sent ? (
        <p className="text-sm text-slate-700">
          Falls es ein Konto mit <b>{email}</b> gibt, haben wir dir einen Link geschickt. Öffne ihn und vergib ein neues Passwort.
          Danach kannst du dich hier wieder anmelden.
        </p>
      ) : (
        <>
          <div>
            <label className="label">E-Mail</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" required />
          </div>
          <ErrorText text={error} />
          <button disabled={busy} className="btn-primary w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Link senden'}</button>
        </>
      )}
      <button type="button" onClick={onBack} className="w-full text-center text-sm text-slate-500 underline">Zurück zur Anmeldung</button>
    </form>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError('Das Passwort ist zu kurz (mindestens 8 Zeichen).');
    setBusy(true);
    setError('');
    try {
      await auth.updatePassword(password);
      onDone();
    } catch (err) {
      setError(auth.authError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="font-semibold">Neues Passwort vergeben</p>
      <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" placeholder="mindestens 8 Zeichen" />
      <ErrorText text={error} />
      <button disabled={busy} className="btn-primary w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Speichern'}</button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Konto vorhanden, aber noch kein Spieler (z. B. falscher Team-Code oder nach E-Mail-Bestätigung)
// ---------------------------------------------------------------------------
function JoinForm({ email, inviteCode, initialError, onJoined, onSignOut }: { email: string; inviteCode: string; initialError: string; onJoined: (p: Player) => void; onSignOut: () => void }) {
  const pending = auth.loadPendingProfile();
  const codeRequired = useCodeRequired();
  const [name, setName] = useState(pending?.name ?? '');
  const [squads, setSquads] = useState<Squad[]>(pending?.squads ?? ['1. Mannschaft']);
  const [role, setRole] = useState<PlayerRole>(pending?.role === 'GK' || pending?.role === 'STAFF' ? pending.role : 'FIELD');
  const [fn, setFn] = useState<StaffFunction | null>(pending?.fn ?? null);
  const [code, setCode] = useState(inviteCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().split(/\s+/).length < 2) return setError('Bitte Vor- und Nachnamen angeben.');
    if (!squads.length) return setError('Bitte mindestens eine Mannschaft auswählen.');
    if (role === 'STAFF' && !fn) return setError('Bitte deine Funktion auswählen (z. B. Betreuer oder Verantwortlicher).');
    setBusy(true);
    setError('');
    try {
      const p = await auth.joinTeam({ name: name.trim().replace(/\s+/g, ' '), role, fn, squads, code });
      auth.clearPendingProfile();
      auth.clearInviteCode();
      onJoined(p);
    } catch (err) {
      setError(auth.authError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-slate-600">Angemeldet als <b>{email}</b>. Noch ein Schritt: Wer bist du?</p>
      <ProfileFields name={name} setName={setName} squads={squads} setSquads={setSquads} role={role} setRole={setRole} fn={fn} setFn={setFn} />
      {codeRequired && <CodeField code={code} setCode={setCode} fromLink={false} />}
      <ErrorText text={error} />
      <button disabled={busy} className="btn-primary w-full">{busy ? <Loader2 size={18} className="animate-spin" /> : 'Zur Mannschaft hinzufügen'}</button>
      <SignOutButton onClick={onSignOut} />
    </form>
  );
}
