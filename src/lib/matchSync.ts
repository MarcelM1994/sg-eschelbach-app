/**
 * Import-Modul für Spiele aus einem externen fussball.de-Scraper.
 *
 * Der Scraper liefert ein JSON-Array von `FussballDeMatch`-Objekten. Jedes Spiel
 * wird anhand von `external_source_id` (= `fussballde:<id>`) duplikatfrei per
 * Upsert in `events` geschrieben. Bereits vorhandene Spiele werden aktualisiert
 * (Anstoß, Ort, Ergebnis, Status …), manuell gepflegte Felder wie der
 * Treffpunkt bleiben erhalten, solange der Scraper sie nicht mitliefert.
 */
import { config } from '../config';
import { upsertEventsByExternalId } from './api';
import { berlinToIso } from './time';
import type { EventInput, MatchStatus, Squad } from './types';

// ---------------------------------------------------------------------------
// Eingabeformat (Scraper → App)
// ---------------------------------------------------------------------------
export type FussballDeStatus =
  | 'scheduled' | 'live' | 'finished' | 'canceled'
  | 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'CANCELED'
  | 'geplant' | 'läuft' | 'beendet' | 'abgesagt' | 'ausgefallen' | 'verlegt';

export interface FussballDeMatch {
  /** Eindeutige Spielkennung von fussball.de (z. B. aus der Spiel-URL "/spiel/…/-/spiel/02TKC4…") */
  id: string;
  /** Zuordnung zur Mannschaft: "1. Mannschaft" | "2. Mannschaft" (auch "Herren", "Herren II", "1", "2" werden erkannt) */
  team?: Squad | string;
  /** Wettbewerb, z. B. "Kreisliga Sinsheim" oder "Kreispokal" */
  competition?: string | null;
  /** Anstoß: ISO-8601 mit Offset ("2027-03-14T15:00:00+01:00") oder deutsche Ortszeit ("14.03.2027 15:00") */
  kickoff: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: number | string | null;
  awayScore?: number | string | null;
  /** Alternativ zu home/awayScore: "3:1" */
  result?: string | null;
  status?: FussballDeStatus | null;
  /** Spielort/Adresse */
  venue?: string | null;
  /** Optionaler Treffpunkt (gleiches Format wie kickoff) */
  meetAt?: string | null;
}

export interface MatchImportOptions {
  /** Erzwingt eine Mannschaft für alle Spiele (z. B. wenn der Scraper pro Team läuft) */
  forceSquad?: Squad;
  /** Namensbestandteil des eigenen Vereins, um Heim/Auswärts zu erkennen */
  clubKeyword?: string;
}

export interface MappedMatch {
  source: FussballDeMatch;
  row: Omit<EventInput, 'id'>;
}

export interface MatchImportError {
  index: number;
  id?: string;
  message: string;
}

export interface MatchImportPreview {
  valid: MappedMatch[];
  errors: MatchImportError[];
}

export interface MatchImportResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: MatchImportError[];
}

export const EXTERNAL_ID_PREFIX = 'fussballde:';

// ---------------------------------------------------------------------------
// Parsing / Mapping
// ---------------------------------------------------------------------------
export function parseKickoff(value: string): string {
  const v = value.trim();
  // Deutsches Format: "14.03.2027 15:00", "So, 14.03.27 15:00", "14.03.2027, 15:00 Uhr"
  const de = v.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})[,\s]+(\d{1,2}):(\d{2})/);
  if (de) {
    let year = Number(de[3]);
    if (year < 100) year += 2000;
    return berlinToIso(year, Number(de[2]), Number(de[1]), Number(de[4]), Number(de[5]));
  }
  // ISO ohne Offset → als Berliner Ortszeit interpretieren
  const isoLocal = v.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(:\d{2})?$/);
  if (isoLocal) {
    return berlinToIso(+isoLocal[1], +isoLocal[2], +isoLocal[3], +isoLocal[4], +isoLocal[5]);
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error(`Ungültiges Datum: "${value}"`);
  return d.toISOString();
}

export function resolveSquad(team: string | undefined, ownTeamName: string): Squad {
  const isSecond = (t: string) => /(^|\s)(2\.?|ii)(\s|$)|2\. mannschaft|reserve/.test(t.toLowerCase());
  const isFirst = (t: string) => /(^|\s)(1\.?|i)(\s|$)|1\. mannschaft|^herren$/.test(t.toLowerCase().trim());
  if (team) {
    if (isSecond(team)) return '2. Mannschaft';
    if (isFirst(team)) return '1. Mannschaft';
  }
  return isSecond(ownTeamName) ? '2. Mannschaft' : '1. Mannschaft';
}

function toScore(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === '' || v === '-') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

export function mapStatus(s: FussballDeMatch['status'], hasScore: boolean): MatchStatus {
  const v = (s ?? '').toString().toLowerCase();
  if (['canceled', 'abgesagt', 'ausgefallen'].includes(v)) return 'CANCELED';
  if (['live', 'läuft'].includes(v)) return 'LIVE';
  if (['finished', 'beendet'].includes(v)) return 'FINISHED';
  if (['scheduled', 'geplant', 'verlegt'].includes(v)) return 'SCHEDULED';
  return hasScore ? 'FINISHED' : 'SCHEDULED';
}

export function mapMatch(m: FussballDeMatch, opts: MatchImportOptions = {}): Omit<EventInput, 'id'> {
  if (!m || typeof m !== 'object') throw new Error('Eintrag ist kein Objekt');
  if (!m.id) throw new Error('Feld "id" fehlt');
  if (!m.kickoff) throw new Error('Feld "kickoff" fehlt');
  if (!m.homeTeam || !m.awayTeam) throw new Error('Felder "homeTeam"/"awayTeam" fehlen');

  const keyword = (opts.clubKeyword ?? config.clubMatchKeyword).toLowerCase();
  const homeIsUs = m.homeTeam.toLowerCase().includes(keyword);
  const awayIsUs = m.awayTeam.toLowerCase().includes(keyword);
  if (!homeIsUs && !awayIsUs) throw new Error(`Kein Team enthält "${keyword}"`);
  const isHome = homeIsUs;
  const ownName = isHome ? m.homeTeam : m.awayTeam;
  const opponent = (isHome ? m.awayTeam : m.homeTeam).trim();

  let homeScore = toScore(m.homeScore);
  let awayScore = toScore(m.awayScore);
  if ((homeScore === null || awayScore === null) && m.result) {
    const r = m.result.match(/(\d+)\s*[:\-]\s*(\d+)/);
    if (r) {
      homeScore = Number(r[1]);
      awayScore = Number(r[2]);
    }
  }
  const status = mapStatus(m.status, homeScore !== null && awayScore !== null);

  const row: Omit<EventInput, 'id'> = {
    title: `${m.homeTeam.trim()} – ${m.awayTeam.trim()}`,
    event_type: 'MATCH',
    squad: opts.forceSquad ?? resolveSquad(m.team, ownName),
    competition: m.competition?.trim() || null,
    starts_at: parseKickoff(m.kickoff),
    opponent,
    is_home: isHome,
    home_score: status === 'CANCELED' ? null : homeScore,
    away_score: status === 'CANCELED' ? null : awayScore,
    match_status: status,
    external_source_id: `${EXTERNAL_ID_PREFIX}${String(m.id).trim()}`,
  } as Omit<EventInput, 'id'>;

  // Optionale Felder nur setzen, wenn vorhanden – sonst bleiben manuell gepflegte Werte erhalten
  const location = m.venue?.trim() || (isHome ? config.homeGround : undefined);
  if (location) (row as Partial<EventInput>).location = location;
  // Treffpunkt: vom Scraper oder Standard (config.meetMinutesBeforeMatch vor Anpfiff)
  (row as Partial<EventInput>).meet_at = m.meetAt
    ? parseKickoff(m.meetAt)
    : new Date(new Date(row.starts_at).getTime() - config.meetMinutesBeforeMatch * 60000).toISOString();
  return row;
}

/** Validiert & mappt ein Roh-JSON (String oder bereits geparst) ohne zu speichern. */
export function previewMatchImport(input: string | unknown, opts: MatchImportOptions = {}): MatchImportPreview {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch (e) {
      return { valid: [], errors: [{ index: -1, message: `Ungültiges JSON: ${(e as Error).message}` }] };
    }
  }
  // auch { matches: [...] } akzeptieren
  if (data && !Array.isArray(data) && Array.isArray((data as { matches?: unknown }).matches)) {
    data = (data as { matches: unknown[] }).matches;
  }
  if (!Array.isArray(data)) return { valid: [], errors: [{ index: -1, message: 'Erwartet wird ein JSON-Array' }] };

  const valid: MappedMatch[] = [];
  const errors: MatchImportError[] = [];
  const seen = new Set<string>();
  data.forEach((raw, index) => {
    const m = raw as FussballDeMatch;
    try {
      const row = mapMatch(m, opts);
      if (seen.has(row.external_source_id!)) throw new Error('Doppelte id im Import');
      seen.add(row.external_source_id!);
      valid.push({ source: m, row });
    } catch (e) {
      errors.push({ index, id: m?.id, message: (e as Error).message });
    }
  });
  return { valid, errors };
}

/** Importiert Spiele duplikatfrei (Upsert auf external_source_id). */
export async function importMatches(input: string | unknown, opts: MatchImportOptions = {}): Promise<MatchImportResult> {
  const { valid, errors } = previewMatchImport(input, opts);
  if (!valid.length) return { inserted: 0, updated: 0, skipped: errors.length, errors };
  const { inserted, updated } = await upsertEventsByExternalId(valid.map((v) => v.row));
  return { inserted, updated, skipped: errors.length, errors };
}

/** Beispiel-Payload, wie ihn der Scraper liefern sollte. */
export const SAMPLE_IMPORT: FussballDeMatch[] = [
  {
    id: '02TKC4ABCD000000VS5489B3VUV9C0HT',
    team: '1. Mannschaft',
    competition: 'Kreisliga Sinsheim',
    kickoff: '2027-03-14T15:00:00+01:00',
    homeTeam: 'SG 2000 Eschelbach',
    awayTeam: 'FC Musterbach',
    status: 'scheduled',
    venue: 'Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach',
  },
  {
    id: '02TKC4ABCD000001VS5489B3VUV9C0HT',
    team: '2. Mannschaft',
    competition: 'Kreisklasse A',
    kickoff: '29.11.2026 13:00',
    homeTeam: 'TSV Beispielhausen II',
    awayTeam: 'SG 2000 Eschelbach II',
    result: '1:3',
    status: 'finished',
  },
];
