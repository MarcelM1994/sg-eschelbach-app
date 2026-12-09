import { useEffect, useState } from 'react';
import { BellRing, Copy, Instagram, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { effectiveAdminPin } from '../config';
import { rememberTeamCodeHash } from '../components/TeamGate';
import { useToast } from '../components/Toast';
import * as api from '../lib/api';
import { generateVapidKeys, getPushConfig } from '../lib/push';
import { copyToClipboard } from '../lib/whatsapp';

export function AppSetup() {
  const toast = useToast();
  const [settings, setSettings] = useState<Record<string, string> | null>(null);
  const [code, setCode] = useState('');
  const [push, setPush] = useState<{ configured: boolean } | null>(null);
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null);
  const [dry, setDry] = useState<string | null>(null);
  const [insta, setInsta] = useState<string | null>(null);

  useEffect(() => {
    api.fetchSettings().then((s) => { setSettings(s); setInsta(s.instagram ?? ''); }).catch(() => setSettings({}));
    void getPushConfig().then(setPush);
  }, []);

  async function saveCode(value: string | null) {
    try {
      const h = value ? await api.hashTeamCode(value) : '';
      await api.saveSetting('team_code_hash', h);
      rememberTeamCodeHash(h || null);
      setSettings(await api.fetchSettings());
      setCode('');
      toast(value ? 'Team-Code gesetzt' : 'Team-Code entfernt');
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  async function testReminders() {
    setDry('…');
    const r = await fetch('/api/reminders?dry=1', { headers: { 'x-admin-pin': effectiveAdminPin } });
    setDry(JSON.stringify(await r.json().catch(() => ({ error: r.status })), null, 1));
  }

  const copy = (t: string) => copyToClipboard(t).then(() => toast('Kopiert'));

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <h2 className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-club-600" /> Team-Code</h2>
        <p className="text-sm text-slate-600">
          Wer die App öffnet, muss einmal pro Gerät diesen Code eingeben. Schützt vor zufälligen Besuchern, die den Link bekommen –
          ist aber kein echter Login. Den Code z. B. in der Mannschafts-WhatsApp-Gruppe teilen.
        </p>
        {settings == null ? <Loader2 className="animate-spin text-slate-400" /> : (
          <>
            <p className="text-sm">Status: {settings.team_code_hash ? <b className="text-emerald-700">aktiv</b> : <b className="text-slate-500">aus</b>}</p>
            <div className="flex gap-2">
              <input className="input" placeholder={settings.team_code_hash ? 'Neuer Code' : 'z. B. rotweiss2000'} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" />
              <button disabled={code.trim().length < 4} onClick={() => saveCode(code)} className="btn-primary shrink-0">Setzen</button>
            </div>
            {settings.team_code_hash && <button onClick={() => saveCode(null)} className="text-sm text-slate-500 underline">Team-Code entfernen</button>}
          </>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="flex items-center gap-2 font-bold"><Instagram size={18} className="text-club-600" /> Instagram</h2>
        <p className="text-sm text-slate-600">Name des Instagram-Profils – erscheint als Link auf der Startseite. Leer lassen = kein Link.</p>
        <div className="flex gap-2">
          <input className="input" placeholder="z. B. sg2000eschelbach" value={insta ?? ''} onChange={(e) => setInsta(e.target.value)} autoCapitalize="none" />
          <button
            onClick={async () => {
              const name = (insta ?? '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?].*$/, '').replace(/^@/, '');
              try {
                await api.saveSetting('instagram', name);
                setInsta(name);
                toast(name ? 'Instagram gespeichert' : 'Instagram-Link entfernt');
              } catch (err) {
                toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
              }
            }}
            className="btn-primary shrink-0"
          >
            Speichern
          </button>
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="flex items-center gap-2 font-bold"><BellRing size={18} className="text-club-600" /> Push-Benachrichtigungen</h2>
        <p className="text-sm">
          Status: {push == null ? '…' : push.configured ? <b className="text-emerald-700">eingerichtet</b> : <b className="text-amber-700">noch nicht eingerichtet</b>}
        </p>
        {push && !push.configured && (
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
            <li>
              <button onClick={async () => setKeys(await generateVapidKeys())} className="btn-secondary !px-3 !py-1.5 text-xs">Schlüssel erzeugen</button>
            </li>
            {keys && (
              <>
                <li>
                  In Vercel → Projekt → <b>Settings → Environment Variables</b> zwei Variablen anlegen:
                  <KeyRow name="VAPID_PUBLIC_KEY" value={keys.publicKey} onCopy={copy} />
                  <KeyRow name="VAPID_PRIVATE_KEY" value={keys.privateKey} onCopy={copy} secret />
                  <span className="text-xs text-slate-500">Den privaten Schlüssel nirgendwo sonst speichern oder verschicken.</span>
                </li>
                <li>Danach in Vercel unter <b>Deployments</b> beim obersten Eintrag „⋯ → Redeploy“.</li>
              </>
            )}
          </ol>
        )}
        <p className="text-xs text-slate-500">
          Erinnerungen gehen täglich gegen 9–10 Uhr raus (Trainings mit Abstimmung bis 15 Uhr am selben Tag, Spiele mit Abstimmungsschluss in den nächsten 24 h).
          Strafen werden sofort beim Eintragen gemeldet. Jeder Spieler schaltet Push unter <i>Mehr → Mein Profil</i> ein.
        </p>
        {push?.configured && (
          <button onClick={testReminders} className="btn-secondary !px-3 !py-1.5 text-xs"><RefreshCw size={14} /> Vorschau: wer würde heute erinnert?</button>
        )}
        {dry && <pre className="max-h-48 overflow-auto rounded-lg bg-slate-50 p-2 text-[11px]">{dry}</pre>}
      </section>
    </div>
  );
}

function KeyRow({ name, value, onCopy, secret }: { name: string; value: string; onCopy: (t: string) => void; secret?: boolean }) {
  return (
    <div className="my-1.5 rounded-lg border border-slate-200 p-2">
      <div className="flex items-center justify-between text-xs font-semibold">
        {name}
        <button onClick={() => onCopy(value)} className="flex items-center gap-1 text-club-600"><Copy size={12} /> Wert kopieren</button>
      </div>
      <code className="block break-all text-[11px] text-slate-600">{secret ? '•'.repeat(24) + ' (versteckt – „Wert kopieren“ nutzen)' : value}</code>
    </div>
  );
}
