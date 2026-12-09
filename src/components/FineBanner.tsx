import { Receipt } from 'lucide-react';
import type { Fine } from '../lib/types';
import { formatEuro } from '../lib/money';

/** Hinweis für Spieler mit offenen Strafen (auf der Termin-Seite). */
export function FineBanner({ openFines, newFines }: { openFines: Fine[]; newFines: Fine[] }) {
  if (!openFines.length) return null;
  const sum = openFines.reduce((s, f) => s + f.amount_cents, 0);
  return (
    <a href="#/strafen" className="mb-4 flex items-center gap-3 rounded-2xl border border-club-100 bg-club-50 p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-club-600 text-white">
        <Receipt size={20} />
      </span>
      <span className="min-w-0 flex-1 text-sm">
        {newFines.length > 0 ? (
          <b className="block text-club-700">
            Neue Strafe{newFines.length > 1 ? 'n' : ''}: {newFines.map((f) => f.title).join(', ')}
          </b>
        ) : (
          <b className="block text-club-700">Du hast offene Strafen</b>
        )}
        <span className="text-slate-600">Offen: {formatEuro(sum)} – jetzt bezahlen ›</span>
      </span>
    </a>
  );
}
