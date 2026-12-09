import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useToast } from '../components/Toast';
import type { KasseState } from '../hooks/useKasse';
import * as api from '../lib/api';
import { normalizePaypalMe, paypalLink } from '../lib/money';

export function KasseSettings({ kasse }: { kasse: KasseState }) {
  const toast = useToast();
  const [paypal, setPaypal] = useState(kasse.settings.paypal_me ?? '');
  const [pin, setPin] = useState(kasse.settings.cashier_pin ?? '');
  const name = normalizePaypalMe(paypal);

  async function save(key: string, value: string, msg: string) {
    try {
      await api.saveSetting(key, value);
      await kasse.reload();
      toast(msg);
    } catch (err) {
      toast(`Fehler: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  return (
    <div className="space-y-3">
      <div className="card space-y-2">
        <div className="font-semibold">PayPal.me der Mannschaftskasse</div>
        <p className="text-sm text-slate-600">
          Name aus dem PayPal.me-Link, z. B. <code>SGEschelbachKasse</code> für paypal.me/SGEschelbachKasse.
          Spieler bekommen dann einen Bezahl-Button mit vorausgefülltem Betrag.
        </p>
        <input className="input" placeholder="paypal.me/…" value={paypal} onChange={(e) => setPaypal(e.target.value)} />
        <div className="flex gap-2">
          <button onClick={() => save('paypal_me', name, name ? 'PayPal gespeichert' : 'PayPal entfernt')} className="btn-primary flex-1">Speichern</button>
          {name && (
            <a href={paypalLink(name, 100)} target="_blank" rel="noreferrer" className="btn-secondary">
              Testen (1 €) <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>
      <div className="card space-y-2">
        <div className="font-semibold">Kassier-PIN</div>
        <p className="text-sm text-slate-600">
          Mit diesem PIN öffnen die Kassiere unter „Strafen → Kassier-Bereich“ die Verwaltung – ohne Zugriff auf den Trainer-Bereich.
          Der Trainer-PIN funktioniert immer.
        </p>
        <input className="input" inputMode="numeric" placeholder="z. B. 4711" value={pin} onChange={(e) => setPin(e.target.value.trim())} />
        <button disabled={!!pin && pin.length < 4} onClick={() => save('cashier_pin', pin, pin ? 'Kassier-PIN gespeichert' : 'Kassier-PIN entfernt')} className="btn-primary w-full">
          Speichern
        </button>
        {!!pin && pin.length < 4 && <p className="text-xs text-red-600">Mindestens 4 Ziffern</p>}
      </div>
    </div>
  );
}
