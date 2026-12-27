import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Loader2, Share, X } from 'lucide-react';
import { disablePush, enablePush, getPushState, sendTestPush, type PushState } from '../lib/push';
import type { Player } from '../lib/types';
import { useToast } from './Toast';

const DISMISS_KEY = 'sge-push-prompt-dismissed';

/** Benachrichtigungen an/aus. `compact` = Hinweis auf der Startseite (verschwindet, wenn aktiv oder weggeklickt). */
export function NotificationsCard({ player, compact }: { player: Player | null; compact?: boolean }) {
  const toast = useToast();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');

  useEffect(() => {
    void getPushState().then(setState);
  }, []);

  if (!state) return compact ? null : <div className="card flex justify-center"><Loader2 className="animate-spin text-slate-400" /></div>;
  if (compact && (dismissed || !player || state === 'needs-install' || state === 'on' || state === 'unsupported' || state === 'not-configured' || state === 'denied')) return null;

  async function run(fn: () => Promise<void>, msg: string) {
    setBusy(true);
    try {
      await fn();
      setState(await getPushState());
      toast(msg);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`card ${compact ? 'relative mb-4 border-club-100 bg-club-50' : ''}`}>
      {compact && (
        <button onClick={() => { localStorage.setItem(DISMISS_KEY, '1'); setDismissed(true); }} className="absolute right-2 top-2 rounded-full p-1.5 text-slate-400 hover:bg-white" aria-label="Hinweis ausblenden"><X size={18} /></button>
      )}
      <h2 className="mb-1 flex items-center gap-2 pr-8 font-bold">
        {state === 'on' ? <BellRing size={18} className="text-emerald-600" /> : <Bell size={18} className="text-club-600" />}
        Benachrichtigungen
      </h2>
      <p className="mb-3 text-sm text-slate-600">
        Erinnerung, wenn du vor Abstimmungsschluss noch nicht abgestimmt hast – und Info bei neuen Strafen.
      </p>

      {state === 'needs-install' && (
        <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <b>iPhone:</b> Benachrichtigungen gehen nur, wenn die App auf dem Home-Bildschirm liegt: In Safari unten auf
          <Share size={14} className="mx-1 inline" /> <b>Teilen</b> → <b>„Zum Home-Bildschirm“</b>, dann die App von dort öffnen und hier aktivieren.
        </div>
      )}
      {state === 'unsupported' && <p className="text-sm text-slate-500">Dieser Browser unterstützt keine Benachrichtigungen.</p>}
      {state === 'not-configured' && <p className="text-sm text-slate-500">Noch nicht eingerichtet – der Trainer muss Push im Trainer-Bereich (Setup) aktivieren.</p>}
      {state === 'denied' && (
        <p className="text-sm text-slate-600">
          Benachrichtigungen sind für diese App blockiert. Erlaube sie in den Einstellungen deines Handys (Mitteilungen → SG 2000) und lade die App neu.
        </p>
      )}
      {state === 'off' && (
        <div className="flex gap-2">
          <button disabled={busy || !player} onClick={() => run(() => enablePush(player!.id), 'Benachrichtigungen aktiviert')} className="btn-primary flex-1">
            <Bell size={16} /> Aktivieren
          </button>
        </div>
      )}
      {state === 'on' && (
        <div className="flex flex-wrap gap-2">
          <span className="badge bg-emerald-100 text-emerald-800">Auf diesem Gerät aktiv</span>
          <button disabled={busy} onClick={() => run(sendTestPush, 'Test gesendet')} className="btn-secondary !px-3 !py-1.5 text-xs">Test senden</button>
          <button disabled={busy} onClick={() => run(disablePush, 'Benachrichtigungen deaktiviert')} className="btn-secondary !px-3 !py-1.5 text-xs">
            <BellOff size={14} /> Ausschalten
          </button>
        </div>
      )}
    </section>
  );
}
