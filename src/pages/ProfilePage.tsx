import { useRef, useState } from 'react';
import { Camera, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { NotificationsCard } from '../components/NotificationsCard';
import { useToast } from '../components/Toast';
import type { ClubData } from '../hooks/useClubData';
import * as api from '../lib/api';
import { prepareProfilePhoto } from '../lib/image';
import type { Player } from '../lib/types';
import { ROLE_LABELS } from '../lib/types';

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
          <p className="text-sm text-slate-600">{ROLE_LABELS[player.role]} · {player.squads.join(' & ')}</p>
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
