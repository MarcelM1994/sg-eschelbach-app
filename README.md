# SG 2000 Eschelbach (Baden) – Vereins-App

Mobile-first Web-App (PWA) für die **1. und 2. Mannschaft**: Termine, 1-Klick Zu-/Absagen, Live-Kaderübersicht, Trainer-Bereich mit WhatsApp-Export, fussball.de-Import und Social-Media-Studio.

**Stack:** React 18 · TypeScript · Vite · Tailwind CSS · Lucide · Supabase (Postgres + Storage + Realtime) · Vercel (Serverless Functions unter `/api`)

---

## Funktionen

| Bereich | Was es kann |
|---|---|
| **Termine** | Chronologische Liste (Kommend / Vorbei), Filter nach Mannschaft (Alle/1./2.) und Art (Alle/Spiele/Trainings), Heim/Auswärts-Badge, Anstoß + Treffpunkt, Wettbewerb, Ergebnis bei beendeten Spielen, Google-Maps-Link |
| **Zu-/Absage** | Name einmal wählen (wird im `localStorage` gemerkt, jederzeit wechselbar), Buttons *Zusage / Unsicher / Absage*, Absagegrund (bei Spielen Pflicht, per `.env` abschaltbar), optimistisches UI, Upsert auf `(event_id, player_id)` |
| **Live-Kader** | Zähler (Zusagen gesamt, TW vs. Feldspieler), aufklappbare Listen für Zusagen, Unsicher, Absagen mit Grund und „Noch keine Rückmeldung“. Aktualisiert sich live über Supabase Realtime |
| **Trainer-Bereich** (PIN) | Spiele und Trainings anlegen/bearbeiten/löschen, **Serientermine** (z. B. Di + Do für X Wochen), Ergebnis-Schnelleingabe (+ Live-Status), Kaderverwaltung (Position, Mannschaften, aktiv/inaktiv), **WhatsApp-Info kopieren** |
| **Import** | `src/lib/matchSync.ts` + Admin-Tab: JSON aus dem fussball.de-Scraper einfügen/hochladen, Vorschau (Neu/Update/Fehler), duplikatfreier Upsert über `external_source_id` |
| **Social-Studio** | Spiel wählen → Caption- und Hashtag-Vorschlag (Vorlage oder Claude API), Live-Vorschau der 1080×1350-Grafik (Canvas), PNG-Download, Speichern als Entwurf (Storage + `social_posts`), Veröffentlichen über `/api/publish-instagram` |
| **PWA** | Manifest, Icons, Service Worker → „Zum Home-Bildschirm hinzufügen“ |

**Demo-Modus:** Ohne Supabase-Variablen läuft die App komplett im Browser mit Beispieldaten (`localStorage`). Admin-PIN dort: **2000**.

---

## Projektstruktur

```
├── api/                          Vercel Serverless Functions
│   ├── _lib/auth.ts              PIN-Prüfung (Header x-admin-pin) + Method-Guard
│   ├── generate-caption.ts       Claude API → Caption + Hashtags (JSON)
│   └── publish-instagram.ts      Instagram Graph API (Container → Publish)
├── public/                       manifest.webmanifest, sw.js, icons/
├── scripts/generate-icons.mjs    PNG-Icons aus icons/icon.svg erzeugen
├── src/
│   ├── admin/                    EventsAdmin, EventForm (inkl. Serien), ResultDialog,
│   │                             PlayersAdmin, ImportAdmin, SocialStudio
│   ├── components/               EventCard, RosterView, AbsenceDialog, PlayerPicker, Header, Modal …
│   ├── data/demoSeed.ts          Beispieldaten für den Demo-Modus
│   ├── hooks/useClubData.ts      Laden, Realtime, optimistisches Speichern
│   ├── lib/
│   │   ├── api.ts                Datenzugriff (Supabase oder Demo-Store)
│   │   ├── matchSync.ts          fussball.de-Import (Interfaces, Mapping, Upsert)
│   │   ├── whatsapp.ts           WhatsApp-Text + Zwischenablage
│   │   ├── graphic.ts            Canvas-Renderer für Matchday/Ergebnis
│   │   ├── captions.ts           Caption-Vorlagen + Aufruf /api/generate-caption
│   │   ├── time.ts               Zeitzonen-Helfer (Europe/Berlin, sommerzeitsicher)
│   │   └── eventUtils.ts, types.ts, supabase.ts, localPrefs.ts
│   ├── pages/                    EventsPage, AdminPage
│   └── config.ts                 Vereinsname, Heimplatz, Farben, Hashtags, Env-Variablen
├── supabase/
│   ├── schema.sql                Tabellen, Indizes, RLS, Realtime, Storage-Bucket
│   └── seed.sql                  Beispieldaten (fiktive Spieler & Gegner)
├── .env.example
└── vercel.json
```

---

## Schritt-für-Schritt-Anleitung

### 1. Lokal im Demo-Modus ausprobieren (2 Minuten, ohne Backend)

```bash
npm install
npm run dev
```

→ http://localhost:5173 öffnen. Admin-Bereich über das Zahnrad, PIN `2000`.

### 2. Supabase einrichten

1. Auf [supabase.com](https://supabase.com) ein neues Projekt anlegen (Region z. B. *Frankfurt*).
2. **SQL Editor → New query** → Inhalt von `supabase/schema.sql` einfügen → **Run**.
   Legt die Tabellen, Indizes, RLS-Policies, Realtime und den öffentlichen Storage-Bucket `social-media` an.
3. Optional Beispieldaten: neue Query mit `supabase/seed.sql` → **Run**.
   (Spieler werden nur angelegt, wenn die Tabelle leer ist; Seed-Termine liegen relativ zu „heute“.)
4. **Project Settings → API**: `Project URL` und den `anon public` Key kopieren.

### 3. Lokal mit Supabase starten

```bash
cp .env.example .env
# .env ausfüllen: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_ADMIN_PIN
npm run dev
```

Der gelbe **DEMO**-Hinweis im Header verschwindet, sobald Supabase verbunden ist.

> Die `/api`-Endpoints laufen nur auf Vercel bzw. lokal mit `npx vercel dev`. Unter `npm run dev` nutzt das Social-Studio automatisch die lokale Caption-Vorlage.

### 4. Auf Vercel deployen

1. Projekt in ein GitHub-Repository pushen.
2. Auf [vercel.com](https://vercel.com) **Add New → Project** → Repository importieren. Vercel erkennt Vite automatisch (`vercel.json` ist dabei).
3. **Environment Variables** setzen:

   | Variable | Pflicht | Zweck |
   |---|---|---|
   | `VITE_SUPABASE_URL` | ✔ | Supabase-Projekt-URL |
   | `VITE_SUPABASE_ANON_KEY` | ✔ | anon Key |
   | `VITE_ADMIN_PIN` | ✔ | PIN für den Trainer-Bereich |
   | `ADMIN_PIN` | ✔ für `/api` | gleicher Wert, prüft die API-Aufrufe serverseitig |
   | `VITE_REQUIRE_REASON_FOR_MATCH_ABSENCE` | – | `false` = Absagegrund bei Spielen optional |
   | `CRON_SECRET` | – | schützt den täglichen fussball.de-Abgleich (beliebige lange Zeichenfolge) |
   | `ANTHROPIC_API_KEY` | – | Caption-Generator mit Claude |
   | `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_ACCOUNT_ID` | – | Instagram-Veröffentlichung |
   | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | – | `/api/publish-instagram` setzt `social_posts.status` |

4. **Deploy**. Nach Änderungen an `VITE_*`-Variablen neu deployen, da sie beim Build eingebaut werden.
5. Link an die Mannschaft schicken. Auf dem Handy:
   **iPhone:** Safari → Teilen → „Zum Home-Bildschirm“. **Android:** Chrome → ⋮ → „App installieren“.

### 5. Optional: Claude-Captions & Instagram

- **Claude:** API-Key in der [Claude Console](https://platform.claude.com) erstellen → als `ANTHROPIC_API_KEY` in Vercel. Der Button „Mit Claude formulieren“ ruft dann `/api/generate-caption` auf (Modell `claude-opus-5-5`, strukturierte JSON-Ausgabe, serverseitiger Refusal-Fallback ist aktiviert).
- **Instagram:** Business- oder Creator-Account, verknüpft mit einer Facebook-Seite. In einer Meta-App einen Long-Lived Token mit `instagram_basic` + `instagram_content_publish` erzeugen. Dazu die IG-User-ID → `INSTAGRAM_ACCESS_TOKEN` / `INSTAGRAM_ACCOUNT_ID`. Im Social-Studio einen Entwurf speichern → „Instagram“.

---

## fussball.de: automatischer Abgleich

`/api/sync-fussballde` holt jede Nacht (Vercel Cron, `vercel.json`) Spielplan und Ergebnisse der
1. Mannschaft (SG 2000 Eschelbach, Kreisklasse A) und der 2. Mannschaft (SpG Eschelbach/Dühren 2 Flex)
direkt von fussball.de und gleicht sie über `external_source_id` ab:

- neue Spiele → angelegt, inkl. Spielort-Adresse und Treffpunkt (75 min vor Anpfiff)
- verlegte Spiele → neue Anstoßzeit, Treffpunkt wandert mit
- Ergebnisse und Absagen → übernommen; selbst eingetragene Ergebnisse bleiben stehen, bis fussball.de eins hat
- Vereinsturniere werden übersprungen

Team-IDs und Einstellungen: `api/_lib/syncCore.ts`. Manuell auslösen: Trainer-Bereich → Import →
„Jetzt von fussball.de aktualisieren“, oder `curl -H "x-admin-pin: <PIN>" https://<app>/api/sync-fussballde?dry=1`
(Trockenlauf). Voraussetzung für den Cron: `CRON_SECRET` in Vercel gesetzt.

## fussball.de-Import (JSON)

Der Scraper (separates Skript) liefert ein JSON-Array. Format siehe `FussballDeMatch` in `src/lib/matchSync.ts`:

```json
[
  {
    "id": "02TKC4ABCD000000VS5489B3VUV9C0HT",
    "team": "1. Mannschaft",
    "competition": "Kreisliga Sinsheim",
    "kickoff": "2027-03-14T15:00:00+01:00",
    "homeTeam": "SG 2000 Eschelbach",
    "awayTeam": "FC Musterbach",
    "status": "scheduled",
    "venue": "Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach"
  },
  {
    "id": "02TKC4ABCD000001VS5489B3VUV9C0HT",
    "team": "2. Mannschaft",
    "kickoff": "29.11.2026 13:00",
    "homeTeam": "TSV Beispielhausen II",
    "awayTeam": "SG 2000 Eschelbach II",
    "result": "1:3"
  }
]
```

- `external_source_id` = `fussballde:<id>` → erneuter Import aktualisiert statt zu duplizieren (Anstoß, Ergebnis, Status, Ort).
- Heim/Auswärts wird über den Vereinsnamen erkannt (`config.clubMatchKeyword = "Eschelbach"`).
- Mannschaft über `team` („1. Mannschaft“, „Herren II“, „2“ …) oder ein „II“/„2“ im eigenen Teamnamen; im Admin-Tab auch erzwingbar.
- `kickoff` als ISO mit Offset oder deutsche Ortszeit (`14.03.2027 15:00`).
- Status: `scheduled|live|finished|canceled` oder deutsch (`abgesagt`, `beendet` …); ohne Status gilt „mit Ergebnis = beendet“.
- Treffpunkt und andere manuell gepflegte Felder bleiben erhalten, solange der Scraper sie nicht mitliefert.

Programmatisch (z. B. aus einem späteren Cron-Endpoint):

```ts
import { importMatches } from './src/lib/matchSync';
const result = await importMatches(jsonArray); // { inserted, updated, skipped, errors }
```

---

## Anpassen

- **Vereinsfarben** für App und Grafiken: `src/config.ts` (`colors`) und `tailwind.config.js` (`club`).
- **Heimplatz, Hashtags, Vereinsname:** `src/config.ts`.
- **Vereinslogo** für die Grafiken: im Social-Studio hochladen (landet in `social-media/logos/`).
- **App-Icon:** `public/icons/icon.svg` ersetzen und `npm run icons` ausführen (braucht Playwright).

## Sicherheit – bitte lesen

Die App kommt bewusst ohne Benutzerkonten aus: Spieler wählen nur ihren Namen, und der Trainer-Bereich ist per PIN geschützt. Der PIN steckt als `VITE_ADMIN_PIN` im ausgelieferten JavaScript und schützt daher nur die **Oberfläche**. Die RLS-Policies erlauben dem anon-Key Schreibzugriffe, damit der Admin-Bereich ohne Login funktioniert. Für einen Vereins-Teamplaner reicht das meist. Wer mehr Schutz braucht, stellt den Admin-Bereich auf Supabase Auth um (Hinweise in Abschnitt 8 von `schema.sql`). Die `/api`-Endpoints prüfen den PIN zusätzlich serverseitig (`ADMIN_PIN`), und alle Geheimnisse (Claude, Instagram, Service-Role-Key) bleiben auf dem Server.

## Skripte

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Typecheck + Produktions-Build nach `dist/` |
| `npm run preview` | Build lokal ansehen (inkl. Service Worker) |
| `npm run typecheck` | Frontend + `/api` typprüfen |
| `npm run icons` | PNG-Icons aus `public/icons/icon.svg` erzeugen |


## Update 2: Strafen, Mannschaftskasse, Abstimmungsfristen, Statistik

1. **Datenbank erweitern:** In Supabase → SQL Editor → New query den Inhalt von
   `supabase/migrations/002_kasse.sql` einfügen und **Run** klicken (legt Strafenkatalog,
   Strafen, Kassenbuchungen und Einstellungen an und füllt den Strafenkatalog).
2. **Kassier einrichten:** App → *Strafen* → *Kassier-Bereich* → Trainer-PIN → *Setup*:
   PayPal.me-Name der Mannschaftskasse und einen eigenen **Kassier-PIN** eintragen.
3. **Abstimmungsfristen:** Training bis 15:00 Uhr am Trainingstag, Spiele bis 24 h vor Anpfiff.
   Danach können nur Trainer (entsperrter Trainer-Bereich) Rückmeldungen ändern:
   im Termin die Kaderliste aufklappen und einen Namen antippen.
4. **Statistik:** Reiter *Statistik* zeigt die Trainingsbeteiligung (Saison ab 1. Juli, 90 / 30 Tage).

Hinweis: Fristen und PINs werden in der App geprüft. Wer technisch versiert ist, könnte die
Datenbank direkt ansprechen – für eine Vereins-App ist das in Ordnung, für echte Zugangskontrolle
müsste auf Supabase-Login umgestellt werden.

## Update 3: Startseite, Tabellen, Spielerprofile

1. In Supabase → SQL Editor `supabase/migrations/003_profile.sql` ausführen (Geburtstag, Foto, Rückennummer + Foto-Speicher).
2. Tabellen kommen über `/api/tables` direkt von fussball.de (1 Stunde zwischengespeichert) – kein FuPa-Widget nötig.
3. Spieler pflegen ihr Profil unter *Mehr → Mein Profil* (nur mit Einwilligung, jederzeit löschbar).

## Update 4: Push, Strafen-Vorschläge, Kalender-Abo, Team-Code

1. In Supabase `supabase/migrations/004_push_vorschlaege.sql` ausführen.
2. Push einrichten: Trainer-Bereich → Setup → „Schlüssel erzeugen“, beide Werte als
   `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` in Vercel eintragen, Redeploy.
   Erinnerungen: Cron `/api/reminders` täglich 08:13 UTC. Neue Strafen: sofort.
3. Kalender-Abo: `/api/calendar?team=1|2&trainings=0|1` (Mehr → Kalender abonnieren).
4. Team-Code: Trainer-Bereich → Setup. Wird als SHA-256-Hash in `app_settings` gespeichert.

## Update 5: Toranalyse

Neue Seite **Toranalyse** (Tabelle → „Toranalyse“, Mehr → „Toranalyse“, Startseite → „Gegnercheck“):
Tore und Gegentore aller Teams der Liga in 15-Minuten-Abschnitten, für beide Mannschaften.

- **Nächstes Spiel:** Vergleich mit dem Gegner (alle Spiele oder Spielort-Vergleich), Gefahren- und Chancenfenster, automatischer Gegnercheck.
- **Team-Auswertung:** beliebiges Team, Vergleich, Heim/Auswärts, Summen oder Ø pro Spiel, Prozent- und Halbzeittabelle.
- **Alle Teams** und **Summen pro Team**.

Die Daten kommen von `/api/goal-analysis?squad=1|2` direkt aus den Spielberichten auf fussball.de
(Kreuztabelle der Staffel → Spielseiten → Torminuten) und aktualisieren sich von selbst.
Damit jedes Spiel nur einmal abgerufen wird, im Supabase SQL Editor einmalig
`supabase/migrations/005_toranalyse.sql` ausführen (ohne die Tabelle funktioniert es auch, nur langsamer).

## Update 6: Anmeldung

Statt den eigenen Namen aus einer Liste zu wählen, meldet sich jeder mit **E-Mail und Passwort** an.
Neue Spieler registrieren sich selbst über den **Einladungslink** (enthält den Team-Code) und legen dabei
Name, Mannschaft und Position an. Alle Daten sind nur noch für angemeldete, aktive Teammitglieder sichtbar.

Einrichtung:

1. Vercel → Settings → Environment Variables: `SUPABASE_SERVICE_ROLE_KEY` setzen (Supabase → Project Settings → API Keys → secret/service_role). Die Serverfunktionen (Spielplan-Sync, Erinnerungen, Kalender-Abo, Push) brauchen ihn, sobald die Daten gesperrt sind.
2. Supabase → SQL Editor: `supabase/migrations/006_anmeldung.sql` ausführen. Beim ersten Ausführen wird die alte Namensliste entfernt.
3. Supabase → Authentication → Sign In / Providers → Email: **„Confirm email" ausschalten** (der kostenlose Mailversand schafft nur wenige Mails pro Stunde).
4. Supabase → Authentication → URL Configuration: Site URL `https://sg-eschelbach-app.vercel.app` (für „Passwort vergessen").
5. In der App: Trainer-Bereich → App-Einstellungen → „Einladung & Team-Code": Code eingeben → Einladungslink per WhatsApp teilen.

Wer die Mannschaft verlässt, wird im Trainer-Bereich deaktiviert und sieht danach nichts mehr.
