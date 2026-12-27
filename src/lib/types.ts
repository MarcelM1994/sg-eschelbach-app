export type Squad = '1. Mannschaft' | '2. Mannschaft';
export type EventSquad = Squad | 'BOTH';
export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD' | 'STAFF';
/** Funktion im Team – zusätzlich zur Position (z. B. Torwart + Co-Trainer) */
export type StaffFunction = 'VERANTWORTLICHER' | 'SPIELERTRAINER' | 'TRAINER' | 'CO_TRAINER' | 'TORWARTTRAINER' | 'BETREUER';
export type EventType = 'MATCH' | 'TRAINING' | 'OTHER';
export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'CANCELED';
export type AttendanceStatus = 'YES' | 'NO' | 'MAYBE';
export type PostType = 'MATCHDAY' | 'RESULT' | 'CUSTOM';
export type PostStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';

export const SQUADS: Squad[] = ['1. Mannschaft', '2. Mannschaft'];

export interface Player {
  id: string;
  name: string;
  role: PlayerRole;
  squads: Squad[];
  is_active: boolean;
  created_at: string;
  /** Verknüpftes Konto (Supabase Auth) */
  user_id?: string | null;
  staff_function?: StaffFunction | null;
  /** Profil (optional, nur mit Einwilligung) */
  birthday?: string | null;
  show_birth_year?: boolean;
  photo_url?: string | null;
  shirt_number?: number | null;
  profile_consent_at?: string | null;
}

export interface ClubEvent {
  id: string;
  title: string;
  event_type: EventType;
  squad: EventSquad;
  competition: string | null;
  starts_at: string;
  meet_at: string | null;
  location: string | null;
  opponent: string | null;
  is_home: boolean | null;
  home_score: number | null;
  away_score: number | null;
  match_status: MatchStatus;
  external_source_id: string | null;
  created_at: string;
}

export type EventInput = Omit<ClubEvent, 'id' | 'created_at'> & { id?: string };

export interface Attendance {
  id: string;
  event_id: string;
  player_id: string;
  status: AttendanceStatus;
  reason: string | null;
  updated_at: string;
  /** vom Trainer geändert: ursprünglicher Status des Spielers */
  admin_override_from?: AttendanceStatus | 'NONE' | null;
}

export interface SocialPost {
  id: string;
  event_id: string | null;
  post_type: PostType;
  caption: string;
  hashtags: string | null;
  image_url: string | null;
  status: PostStatus;
  scheduled_for: string | null;
  published_at: string | null;
  created_at: string;
}

export const ROLE_LABELS: Record<PlayerRole, string> = {
  GK: 'Torwart',
  DEF: 'Abwehr',
  MID: 'Mittelfeld',
  FWD: 'Sturm',
  STAFF: 'Kein Spieler (nur Staff)',
};

export const FUNCTION_LABELS: Record<StaffFunction, string> = {
  VERANTWORTLICHER: 'Verantwortlicher',
  SPIELERTRAINER: 'Spielertrainer',
  TRAINER: 'Trainer',
  CO_TRAINER: 'Co-Trainer',
  TORWARTTRAINER: 'Torwarttrainer',
  BETREUER: 'Betreuer',
};

/** z. B. "Torwart · Co-Trainer" oder "Trainer" (Staff ohne Position) */
export function roleText(p: Pick<Player, 'role' | 'staff_function'>): string {
  const fn = p.staff_function ? FUNCTION_LABELS[p.staff_function] : '';
  if (p.role === 'STAFF') return fn || 'Staff';
  return fn ? `${ROLE_LABELS[p.role]} · ${fn}` : ROLE_LABELS[p.role];
}

export const STATUS_LABELS: Record<MatchStatus, string> = {
  SCHEDULED: 'Geplant',
  LIVE: 'Live',
  FINISHED: 'Beendet',
  CANCELED: 'Abgesagt',
};

// ---------------------------------------------------------------------------
// Strafen & Mannschaftskasse
// ---------------------------------------------------------------------------
export type FineStatus = 'OPEN' | 'REPORTED' | 'PAID' | 'WAIVED';
export type PaidMethod = 'CASH' | 'PAYPAL';

export interface FineCatalogItem {
  id: string;
  name: string;
  amount_cents: number;
  sort: number;
  is_active: boolean;
  created_at: string;
}

export interface Fine {
  id: string;
  player_id: string;
  catalog_id: string | null;
  title: string;
  amount_cents: number;
  note: string | null;
  fine_date: string;
  status: FineStatus;
  paid_method: PaidMethod | null;
  reported_at: string | null;
  paid_at: string | null;
  created_at: string;
  event_id?: string | null;
  notified_at?: string | null;
}

export interface CashTransaction {
  id: string;
  kind: 'IN' | 'OUT';
  title: string;
  amount_cents: number;
  tx_date: string;
  created_at: string;
}

export const FINE_STATUS_LABELS: Record<FineStatus, string> = {
  OPEN: 'Offen',
  REPORTED: 'Bezahlt gemeldet',
  PAID: 'Bezahlt',
  WAIVED: 'Erlassen',
};
