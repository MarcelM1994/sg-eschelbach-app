import { useState } from 'react';
import { CalendarPlus, Copy } from 'lucide-react';
import { Segmented } from '../components/Segmented';
import { useToast } from '../components/Toast';
import { copyToClipboard } from '../lib/whatsapp';

export function CalendarPage() {
  const toast = useToast();
  const [team, setTeam] = useState<'all' | '1' | '2'>('all');
  const [trainings, setTrainings] = useState<'1' | '0'>('1');
  const params = new URLSearchParams();
  if (team !== 'all') params.set('team', team);
  if (trainings === '0') params.set('trainings', '0');
  const path = `/api/calendar${params.size ? `?${params}` : ''}`;
  const https = `${window.location.origin}${path}`;
  const webcal = https.replace(/^https?:/, 'webcal:');
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pb-28 pt-4">
      <section className="card space-y-3">
        <h1 className="flex items-center gap-2 text-lg font-bold"><CalendarPlus size={20} className="text-club-600" /> Kalender abonnieren</h1>
        <p className="text-sm text-slate-600">
          Alle Termine landen automatisch in deinem Handy-Kalender und werden bei Änderungen (Verlegung, Absage, Ergebnis) aktualisiert.
        </p>
        <Segmented ariaLabel="Mannschaft" value={team} onChange={setTeam} options={[
          { value: 'all', label: 'Beide' }, { value: '1', label: '1. Mannschaft' }, { value: '2', label: '2. Mannschaft' },
        ]} />
        <Segmented ariaLabel="Umfang" value={trainings} onChange={setTrainings} options={[
          { value: '1', label: 'Spiele + Trainings' }, { value: '0', label: 'Nur Spiele' },
        ]} />
        <a href={webcal} className="btn-primary w-full"> iPhone / Mac / Outlook</a>
        <a href={google} target="_blank" rel="noreferrer" className="btn-secondary w-full">Google Kalender / Android</a>
        <button onClick={() => copyToClipboard(https).then(() => toast('Link kopiert'))} className="flex w-full items-center justify-center gap-1.5 text-sm text-slate-500 underline">
          <Copy size={14} /> Link kopieren
        </button>
      </section>
      <section className="card space-y-2 text-sm text-slate-600">
        <h2 className="font-semibold text-slate-900">So geht's</h2>
        <p><b>iPhone:</b> Button antippen → „Abonnieren“ → „Hinzufügen“. Fertig.</p>
        <p><b>Android:</b> Google Kalender im Browser öffnen (Button), mit deinem Google-Konto „Hinzufügen“ bestätigen. Danach erscheint der Kalender in der Kalender-App (ggf. unter Einstellungen → Synchronisieren einschalten).</p>
        <p className="text-xs text-slate-500">Hinweis: Kalender-Apps aktualisieren Abos nur alle paar Stunden. Zu- und Absagen gehen weiterhin nur in der App.</p>
      </section>
    </div>
  );
}
