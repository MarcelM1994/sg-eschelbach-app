-- =====================================================================
--  SG 2000 Eschelbach (Baden) – Teamplaner
--  Komplettes Datenbank-Setup für den Supabase SQL Editor.
--  Idempotent: kann mehrfach ausgeführt werden.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) players
-- ---------------------------------------------------------------------
create table if not exists public.players (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  role        text not null default 'MID'
              check (role in ('GK', 'DEF', 'MID', 'FWD', 'STAFF')),
  squads      text[] not null default '{"1. Mannschaft","2. Mannschaft"}',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint players_squads_valid
    check (squads <@ array['1. Mannschaft', '2. Mannschaft']::text[])
);

create index if not exists players_active_idx on public.players (is_active);
create index if not exists players_squads_gin on public.players using gin (squads);
create index if not exists players_name_idx   on public.players (lower(name));

-- ---------------------------------------------------------------------
-- 2) events
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null,
  event_type          text not null check (event_type in ('MATCH', 'TRAINING', 'OTHER')),
  squad               text not null check (squad in ('1. Mannschaft', '2. Mannschaft', 'BOTH')),
  competition         text,
  starts_at           timestamptz not null,
  meet_at             timestamptz,
  location            text,
  opponent            text,
  is_home             boolean,
  home_score          int check (home_score is null or home_score >= 0),
  away_score          int check (away_score is null or away_score >= 0),
  match_status        text not null default 'SCHEDULED'
                      check (match_status in ('SCHEDULED', 'LIVE', 'FINISHED', 'CANCELED')),
  external_source_id  text unique,
  created_at          timestamptz not null default now()
);

create index if not exists events_starts_at_idx     on public.events (starts_at);
create index if not exists events_squad_starts_idx  on public.events (squad, starts_at);
create index if not exists events_type_starts_idx   on public.events (event_type, starts_at);

-- ---------------------------------------------------------------------
-- 3) attendances
-- ---------------------------------------------------------------------
create table if not exists public.attendances (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  player_id   uuid not null references public.players (id) on delete cascade,
  status      text not null check (status in ('YES', 'NO', 'MAYBE')),
  reason      text,
  updated_at  timestamptz not null default now(),
  constraint attendances_event_player_key unique (event_id, player_id)
);

create index if not exists attendances_event_idx  on public.attendances (event_id);
create index if not exists attendances_player_idx on public.attendances (player_id);

-- updated_at automatisch bei jedem Update setzen
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists attendances_touch_updated_at on public.attendances;
create trigger attendances_touch_updated_at
  before update on public.attendances
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 4) social_posts
-- ---------------------------------------------------------------------
create table if not exists public.social_posts (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid references public.events (id) on delete set null,
  post_type      text not null check (post_type in ('MATCHDAY', 'RESULT', 'CUSTOM')),
  caption        text not null,
  hashtags       text,
  image_url      text,
  status         text not null default 'DRAFT' check (status in ('DRAFT', 'SCHEDULED', 'PUBLISHED')),
  scheduled_for  timestamptz,
  published_at   timestamptz,
  created_at     timestamptz not null default now()
);

create index if not exists social_posts_event_idx  on public.social_posts (event_id);
create index if not exists social_posts_status_idx on public.social_posts (status, scheduled_for);

-- ---------------------------------------------------------------------
-- 5) Row Level Security
-- ---------------------------------------------------------------------
-- Die App arbeitet ohne Benutzerkonten (Spieler wählen nur ihren Namen,
-- Admin-Bereich per PIN). Deshalb:
--   * Lesen: für alle (anon) erlaubt.
--   * attendances: anon darf zu-/absagen (insert/update/delete).
--   * players/events/social_posts: Schreibrechte für anon, damit der
--     PIN-geschützte Admin-Bereich direkt mit dem anon-Key arbeiten kann.
--
-- WICHTIG: Der Admin-PIN schützt nur die Oberfläche. Wer den anon-Key
-- kennt, könnte technisch auch Termine ändern. Für einen Vereins-Teamplaner
-- ist das meist ausreichend. Strengere Variante: siehe Abschnitt 8 unten.
-- ---------------------------------------------------------------------
-- Tabellenrechte für die API-Rollen. Neuere Supabase-Projekte vergeben diese
-- nicht mehr automatisch – ohne sie meldet die App "permission denied for table …".
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete
  on public.players, public.events, public.attendances, public.social_posts
  to anon, authenticated;

alter table public.players      enable row level security;
alter table public.events       enable row level security;
alter table public.attendances  enable row level security;
alter table public.social_posts enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['players', 'events', 'attendances', 'social_posts'] loop
    execute format('drop policy if exists "%1$s_select_all" on public.%1$s', t);
    execute format('drop policy if exists "%1$s_insert_all" on public.%1$s', t);
    execute format('drop policy if exists "%1$s_update_all" on public.%1$s', t);
    execute format('drop policy if exists "%1$s_delete_all" on public.%1$s', t);

    execute format('create policy "%1$s_select_all" on public.%1$s for select to anon, authenticated using (true)', t);
    execute format('create policy "%1$s_insert_all" on public.%1$s for insert to anon, authenticated with check (true)', t);
    execute format('create policy "%1$s_update_all" on public.%1$s for update to anon, authenticated using (true) with check (true)', t);
    execute format('create policy "%1$s_delete_all" on public.%1$s for delete to anon, authenticated using (true)', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 6) Realtime für die Live-Kaderübersicht
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.attendances;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.events;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 7) Storage: öffentlicher Bucket "social-media"
--    (Vereinslogos, gerenderte Matchday-/Ergebnis-Grafiken)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social-media', 'social-media', true, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "social_media_public_read" on storage.objects;
create policy "social_media_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'social-media');

drop policy if exists "social_media_upload" on storage.objects;
create policy "social_media_upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'social-media');

drop policy if exists "social_media_update" on storage.objects;
create policy "social_media_update" on storage.objects
  for update to anon, authenticated
  using (bucket_id = 'social-media')
  with check (bucket_id = 'social-media');

-- ---------------------------------------------------------------------
-- 8) OPTIONAL – strengere Absicherung (später, z. B. mit Supabase Auth):
--    Schreibrechte auf players/events/social_posts nur für eingeloggte
--    Trainer. Dazu die *_insert_all/_update_all/_delete_all Policies der
--    drei Tabellen löschen und z. B. ersetzen durch:
--
--    create policy "events_write_staff" on public.events
--      for all to authenticated using (true) with check (true);
--
--    und im Frontend den Admin-Login auf supabase.auth umstellen.
-- ---------------------------------------------------------------------
