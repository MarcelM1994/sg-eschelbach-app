import { config } from '../config';

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-28 pt-4">
      <article className="card space-y-3 text-sm leading-relaxed text-slate-700">
        <h1 className="text-xl font-bold text-slate-900">Datenschutz</h1>
        <p>
          Diese App ist ein internes Organisations-Werkzeug der Herrenmannschaften des {config.clubName}.
          Verantwortlich ist der Verein; Ansprechpartner sind die Trainer der 1. und 2. Mannschaft.
        </p>
        <h2 className="font-semibold text-slate-900">Welche Daten werden gespeichert?</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Kader:</b> Name, Position, Mannschaft – für die Spiel- und Trainingsorganisation.</li>
          <li><b>Rückmeldungen:</b> Zu-/Absagen zu Terminen inkl. optionalem Grund. Bitte bei Absagen keine Gesundheitsdetails angeben – „krank“ oder „verletzt“ reicht.</li>
          <li><b>Strafen & Mannschaftskasse:</b> vergebene Strafen, Beträge und Zahlungsstatus.</li>
          <li><b>Freiwillige Profilangaben:</b> Foto, Geburtstag, Rückennummer – nur nach deiner Einwilligung im Profil. Fotos werden verkleinert und ohne Metadaten (z. B. GPS-Standort) gespeichert.</li>
          <li><b>Auf deinem Gerät:</b> welcher Spieler du bist und Filtereinstellungen (localStorage). Es gibt keine Werbe- oder Analyse-Cookies.</li>
        </ul>
        <h2 className="font-semibold text-slate-900">Wo liegen die Daten?</h2>
        <p>
          Die Daten liegen in einer Datenbank bei Supabase, die App wird über Vercel ausgeliefert.
          Spielpläne, Tabellen, Torminuten und Vereinswappen werden von fussball.de abgerufen – über den Server der App, die Handys verbinden sich dabei nicht selbst mit fussball.de. Bei der PayPal-Zahlung gelten die Datenschutzbestimmungen von PayPal.
        </p>
        <h2 className="font-semibold text-slate-900">Wer kann die Daten sehen?</h2>
        <p>
          Alle, die den Link zur App haben. Gib den Link daher nur innerhalb der Mannschaft weiter.
        </p>
        <h2 className="font-semibold text-slate-900">Deine Rechte</h2>
        <p>
          Profilangaben kannst du unter <a href="#/profil" className="text-club-600 underline">Mein Profil</a> jederzeit ändern oder
          mit „Einwilligung widerrufen“ vollständig löschen. Für Auskunft oder Löschung weiterer Daten wende dich an die Trainer.
        </p>
      </article>
    </div>
  );
}
