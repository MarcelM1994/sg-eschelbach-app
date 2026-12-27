import { useRef, useState } from 'react';
import { Camera, KeyRound, Loader2, LogOut, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { PasswordInput, useAuth } from '../components/AuthGate';
import { isDemoMode } from '../config';
import * as auth from '../lib/auth';
import { Avatar } from '../components/Avatar';
import { NotificationsCard } from '../components/NotificationsCard';
import { useToast } from '../components/Toast';
import type { ClubData } from '../hooks/useClubData';
import * as api from '../lib/api';
import { prepareProfilePhoto } from '../lib/image';
import type { Player, PlayerRole, Squad, StaffFunction } from '../lib/types';
import { SQUADS, roleText } from '../lib/types';
import { RoleFields } from '../components/RoleFields';

export function ProfilePage({ data, currentPlayer, onNeedPlayer }: { data: ClubData; currentPlayer: Player | null; onNeedPlayer: () => void }) {
  if (!currentPlayer) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-4">
        <button onClick={onNeedPlayer} className="card w-full text-left">
          <div className="font-semibold text-club-700">👋 Wer bist du?</div>
          <div className="text-sm text-slate-600">Wähle zuerst deinen Namen.</div>
        </button>
      </div>
    );
  }
  return <ProfileForm key={currentPlayer.id} data={data} player={currentPlayer} />;
}

function ProfileForm({ data, player }: { data: ClubData; player: Player }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [birthday, setBirthday] = useState(player.birthday ?? '');
  const [showYear, setShowYear] = useState(!!player.show_birth_year);
  const [number, setNumber] = useState(player.shirt_number?.toString() ?? '');
  const [consent, setConsent] = useState(!!player.profile_consent_at);
  const [busy, setBusy] = useState(false);

  async function patch(p: Partial<Player>, msg: string) {
    setBusy(true);
    try {
      await api.updatePlayer(player.id, p);
      await data.reload();
      toast(msg);
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err);
      toast(m.includes('column') || m.includes('bucket') ? 'Profil-Funktion noch nicht eingerichtet (SQL-Update 003 fehlt)' : `Fehler: ${m}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    if (!consent) return toast('Bitte zuerst der Veröffentlichung zustimmen', 'error');
    setBusy(true);
    try {
      const blob = await prepareProfilePhoto(file);
      const url = await api.uploadPlayerPhoto(player.id, blob);
      await api.updatePlayer(player.id, { photo_url: url, profile_consent_at: player.profile_consent_at ?? new Date().toISOString() });
      await data.reload();
      toast('Foto gespeichert');
    } catch (err) {
      toast(`Foto-Upload fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removePhoto() {
    setBusy(true);
    try {
      await api.deletePlayerPhoto(player.id);
      await api.updatePlayer(player.id, { photo_url: null });
      await data.reload();
      toast('Foto gelöscht');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!confirm('Einwilligung widerrufen? Foto, Geburtstag und Rückennummer werden gelöscht.')) return;
    setBusy(true);
    try {
      if (player.photo_url) await api.deletePlayerPhoto(player.id).catch(() => {});
      await api.updatePlayer(player.id, { photo_url: null, birthday: null, show_birth_year: false, shirt_number: null, profile_consent_at: null });
      await data.reload();
      setBirthday(''); setNumber(''); setShowYear(false); setConsent(false);
      toast('Profildaten gelöscht');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  const n = number.trim() ? Number(number) : null;
  const numberValid = n == null || (Number.isInteger(n) && n >= 1 && n <= 99);

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pb-28 pt-4">
      <section className="card flex items-center gap-4">
        <div className="relative">
          <Avatar player={player} size={88} />
          {busy && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/60"><Loader2 className="animate-spin" /></span>}
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold">{player.name}</h1>
          <p className="text-sm text-slate-600">{roleText(player)} · {player.squads.join(' & ')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button disabled={busy || !consent} onClick={() => fileRef.current?.click()} className="btn-secondary !px-3 !py-1.5 text-xs">
              <Camera size={14} /> {player.photo_url ? 'Foto ändern' : 'Foto hochladen'}
            </button>
            {player.photo_url && (
              <button disabled={busy} onClick={removePhoto} className="btn-secondary !px-3 !py-1.5 text-xs text-red-600">
                <Trash2 size={14} /> Löschen
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </div>
      </section>

      <NotificationsCard player={player} />

      {!isDemoMode && <AccountCard data={data} player={player} />}

      <section className="card space-y-3">
        <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-club-600" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Ich bin einverstanden, dass mein <b>Foto</b>, mein <b>Geburtstag</b> und meine <b>Rückennummer</b> in der
            Team-App für Mitspieler und Trainer sichtbar sind. Die Angaben sind freiwillig; ich kann sie jederzeit hier
            ändern oder löschen. <a href="#/datenschutz" className="text-club-600 underline">Datenschutz</a>
          </span>
        </label>

        <div className={consent ? '' : 'pointer-events-none opacity-50'}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Geburtstag</label>
              <input type="date" className="input" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
            </div>
            <div>
              <label className="label">Rückennummer</label>
              <input className={`input ${numberValid ? '' : 'border-red-500'}`} inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="z. B. 10" />
            </div>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-club-600" checked={showYear} onChange={(e) => setShowYear(e.target.checked)} />
            Geburtsjahr/Alter anzeigen (sonst nur Tag und Monat)
          </label>
        </div>

        <button
          disabled={busy || !numberValid}
          onClick={() =>
            consent
              ? patch(
                  { birthday: birthday || null, show_birth_year: showYear, shirt_number: n, profile_consent_at: player.profile_consent_at ?? new Date().toISOString() },
                  'Profil gespeichert',
                )
              : withdraw()
          }
          className="btn-primary w-full"
        >
          Speichern
        </button>
        {player.profile_consent_at && (
          <button disabled={busy} onClick={withdraw} className="flex w-full items-center justify-center gap-1.5 text-sm text-slate-500 underline">
            <ShieldCheck size={14} /> Einwilligung widerrufen & alles löschen
          </button>
        )}
      </section>
    </div>
  );
}

/** Eigene Stammdaten, Passwort und Abmelden */
function AccountCard({ data, player }: { data: ClubData; player: Player }) {
  const toast = useToast();
  const { email, signOut } = useAuth();
  const [name, setName] = useState(player.name);
  const [squads, setSquads] = useState<Squad[]>(player.squads);
  const [role, setRole] = useState<PlayerRole>(player.role);
  const [fn, setFn] = useState<StaffFunction | null>(player.staff_function ?? null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const changed = name.trim() !== player.name || role !== player.role || fn !== (player.staff_function ?? null) || squads.join() !== player.squads.join();

  const toggle = (s: Squad) => setSquads(squads.includes(s) ? squads.filter((x) => x !== s) : SQUADS.filter((x) => x === s || squads.includes(x)));

  async function saveData() {
    if (name.trim().split(/\s+/).length < 2) return toast('Bitte Vor- und Nachnamen angeben', 'error');
    if (!squads.length) return toast('Bitte mindestens eine Mannschaft wählen', 'error');
    if (role === 'STAFF' && !fn) return toast('Bitte eine Funktion wählen', 'error');
    setBusy(true);
    try {
      await api.updatePlayer(player.id, { name: name.trim().replace(/\s+/g, ' '), role, staff_function: fn, squads });
      await data.reload();
      toast('Gespeichert');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function savePassword() {
    if (password.length < 8) return toast('Mindestens 8 Zeichen', 'error');
    setBusy(true);
    try {
      await auth.updatePassword(password);
      setPassword('');
      toast('Passwort geändert');
    } catch (err) {
      toast(auth.authError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3">
      <h2 className="flex items-center gap-2 font-bold"><UserRound size={18} className="text-club-600" /> Mein Konto</h2>
      <p className="text-sm text-slate-600">Angemeldet als <b>{email}</b></p>
      <div>
        <label className="label">Vor- und Nachname</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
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
      </div>
      <RoleFields role={role} setRole={setRole} fn={fn} setFn={setFn} />
      {changed && <button disabled={busy} onClick={saveData} className="btn-primary w-full">Änderungen speichern</button>}

      <div className="border-t border-slate-100 pt-3">
        <label className="label flex items-center gap-1.5"><KeyRound size={14} /> Neues Passwort</label>
        <div className="flex gap-2">
          <div className="flex-1"><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" placeholder="mindestens 8 Zeichen" /></div>
          <button disabled={busy || !password} onClick={savePassword} className="btn-secondary shrink-0">Ändern</button>
        </div>
      </div>

      <button onClick={() => { if (confirm('Auf diesem Gerät abmelden?')) void signOut(); }} className="btn-secondary w-full text-red-600">
        <LogOut size={16} /> Abmelden
      </button>
    </section>
  );
}
