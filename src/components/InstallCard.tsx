import { useEffect, useState } from 'react';
import { Download, EllipsisVertical, Share, Smartphone, X } from 'lucide-react';
import { canPromptInstall, isAndroid, isIos, isStandalone, onInstallChange, promptInstall } from '../lib/install';

const DISMISS_KEY = 'sge-install-hint-dismissed';

/** Hinweis auf der Startseite: App auf den Startbildschirm legen (nur im Browser, wegklickbar). */
export function InstallCard() {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const [canPrompt, setCanPrompt] = useState(canPromptInstall);
  useEffect(() => onInstallChange(() => setCanPrompt(canPromptInstall())), []);

  if (dismissed || isStandalone()) return null;
  const ios = isIos();
  const android = isAndroid();
  if (!ios && !android && !canPrompt) return null;

  const close = () => { localStorage.setItem(DISMISS_KEY, '1'); setDismissed(true); };

  return (
    <section className="card relative mb-4 border-club-100 bg-club-50">
      <button onClick={close} className="absolute right-2 top-2 rounded-full p-1.5 text-slate-400 hover:bg-white" aria-label="Hinweis ausblenden"><X size={18} /></button>
      <h2 className="mb-1 flex items-center gap-2 pr-8 font-bold"><Smartphone size={18} className="text-club-600" /> App auf den Startbildschirm</h2>
      {canPrompt ? (
        <>
          <p className="mb-3 text-sm text-slate-600">Dann öffnest du die App wie jede andere – mit Wappen-Symbol und ohne Browserleiste.</p>
          <button onClick={() => void promptInstall()} className="btn-primary w-full"><Download size={16} /> App installieren</button>
        </>
      ) : ios ? (
        <p className="text-sm text-slate-700">
          In <b>Safari</b> unten auf <Share size={14} className="mx-0.5 inline" /> <b>Teilen</b> tippen → <b>„Zum Home-Bildschirm“</b>.
          Danach die App über das Wappen-Symbol öffnen und dich dort einmal anmelden – erst dann funktionieren auch Benachrichtigungen.
        </p>
      ) : (
        <p className="text-sm text-slate-700">
          In <b>Chrome</b> oben rechts auf <EllipsisVertical size={14} className="mx-0.5 inline" /> tippen → <b>„App installieren“</b> bzw.
          <b> „Zum Startbildschirm hinzufügen“</b>.
        </p>
      )}
    </section>
  );
}
