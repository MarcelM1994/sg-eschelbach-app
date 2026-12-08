export type Squad = '1. Mannschaft' | '2. Mannschaft';
export type EventSquad = Squad | 'BOTH';
export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD' | 'STAFF';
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
  STAFF: 'Trainer/Staff',
};

export const STATUS_LABELS: Record<MatchStatus, string> = {
  SCHEDULED: 'Geplant',
  LIVE: 'Live',
  FINISHED: 'Beendet',
  CANCELED: 'Abgesagt',
};
