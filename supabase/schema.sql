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

-- =====================================================================
-- 9) Strafenkatalog & Mannschaftskasse (identisch mit migrations/002_kasse.sql)
-- =====================================================================
-- Strafenkatalog
create table if not exists public.fine_catalog (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique,
  amount_cents  integer not null check (amount_cents >= 0),
  sort          integer not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- Vergebene Strafen
create table if not exists public.fines (
  id            uuid primary key default gen_random_uuid(),
  player_id     uuid not null references public.players(id) on delete cascade,
  catalog_id    uuid references public.fine_catalog(id) on delete set null,
  title         text not null,
  amount_cents  integer not null check (amount_cents >= 0),
  note          text,
  fine_date     date not null default current_date,
  status        text not null default 'OPEN'
                check (status in ('OPEN', 'REPORTED', 'PAID', 'WAIVED')),
  paid_method   text check (paid_method in ('CASH', 'PAYPAL')),
  reported_at   timestamptz,
  paid_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists fines_player_idx on public.fines (player_id);
create index if not exists fines_status_idx on public.fines (status);

-- Sonstige Kassenbewegungen (Startbestand, Ausgaben, Spenden …)
create table if not exists public.cash_transactions (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('IN', 'OUT')),
  title         text not null,
  amount_cents  integer not null check (amount_cents >= 0),
  tx_date       date not null default current_date,
  created_at    timestamptz not null default now()
);

-- Einstellungen (PayPal.me-Name, Kassier-PIN)
create table if not exists public.app_settings (
  key    text primary key,
  value  text
);

grant select, insert, update, delete
  on public.fine_catalog, public.fines, public.cash_transactions, public.app_settings
  to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['fine_catalog', 'fines', 'cash_transactions', 'app_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_select_all" on public.%I', t, t);
    execute format('create policy "%s_select_all" on public.%I for select to anon, authenticated using (true)', t, t);
    execute format('drop policy if exists "%s_insert_all" on public.%I', t, t);
    execute format('create policy "%s_insert_all" on public.%I for insert to anon, authenticated with check (true)', t, t);
    execute format('drop policy if exists "%s_update_all" on public.%I', t, t);
    execute format('create policy "%s_update_all" on public.%I for update to anon, authenticated using (true) with check (true)', t, t);
    execute format('drop policy if exists "%s_delete_all" on public.%I', t, t);
    execute format('create policy "%s_delete_all" on public.%I for delete to anon, authenticated using (true)', t, t);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and tablename = 'fines') then
    alter publication supabase_realtime add table public.fines;
  end if;
end $$;

-- Strafenkatalog der SG (Stand: Screenshot) – Beträge in Cent
insert into public.fine_catalog (name, amount_cents, sort) values
  ('Zeitung oder Fupa 11 (Kasten) (freiwillig)', 3000, 1),
  ('Kleine Dummheit',                             333, 2),
  ('Große Dummheit',                              889, 3),
  ('Gelb wegen Meckern',                          300, 4),
  ('Zu spät zur Sitzung',                         200, 5),
  ('Elfer verschießen (Kasten) (freiwillig)',    3000, 6),
  ('Gelb/Rote Karte',                             500, 7),
  ('Kein Präsentationsoutfit zum Spiel',          200, 8),
  ('In der App falsch oder nicht abgestimmt',     200, 9),
  ('Training gefehlt ohne abmelden',              300, 10),
  ('Zu spät zum Spiel (ohne absagen)',            400, 11),
  ('Rote Karte (Kasten Bier)',                   3000, 12),
  ('Zu spät zum Training (ohne absagen)',         200, 13)
on conflict (name) do nothing;

-- 10) Spielerprofile (identisch mit migrations/003_profile.sql)
alter table public.players add column if not exists birthday date;
alter table public.players add column if not exists show_birth_year boolean not null default false;
alter table public.players add column if not exists photo_url text;
alter table public.players add column if not exists shirt_number smallint;
-- Zeitpunkt der Einwilligung in die Veröffentlichung von Foto/Geburtstag in der App
alter table public.players add column if not exists profile_consent_at timestamptz;

-- Öffentlicher Bucket für Spielerfotos (werden in der App verkleinert, ohne Metadaten hochgeladen)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', true, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "player_photos_read" on storage.objects;
create policy "player_photos_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'player-photos');
drop policy if exists "player_photos_insert" on storage.objects;
create policy "player_photos_insert" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'player-photos');
drop policy if exists "player_photos_update" on storage.objects;
create policy "player_photos_update" on storage.objects
  for update to anon, authenticated using (bucket_id = 'player-photos') with check (bucket_id = 'player-photos');
drop policy if exists "player_photos_delete" on storage.objects;
create policy "player_photos_delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'player-photos');

-- 11) Push & Strafen-Vorschläge (identisch mit migrations/004_push_vorschlaege.sql)
-- Push-Abos (ein Eintrag pro Gerät)
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid references public.players(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

-- Strafe kann sich auf einen Termin beziehen (für Vorschläge); Benachrichtigung merken
alter table public.fines add column if not exists event_id uuid references public.events(id) on delete set null;
alter table public.fines add column if not exists notified_at timestamptz;

-- Trainer hat Rückmeldung geändert: ursprünglicher Status des Spielers (NONE = keine Rückmeldung)
alter table public.attendances add column if not exists admin_override_from text
  check (admin_override_from in ('YES', 'NO', 'MAYBE', 'NONE'));

-- Verworfene Strafen-Vorschläge
create table if not exists public.fine_dismissals (
  event_id    uuid not null references public.events(id) on delete cascade,
  player_id   uuid not null references public.players(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (event_id, player_id)
);

grant select, insert, update, delete on public.push_subscriptions, public.fine_dismissals to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['push_subscriptions', 'fine_dismissals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s_all" on public.%I', t, t);
    execute format('create policy "%s_all" on public.%I for all to anon, authenticated using (true) with check (true)', t, t);
  end loop;
end $$;

-- Vorschläge erst für Termine ab heute (ältere Termine wurden nicht über die App gepflegt)
insert into public.app_settings (key, value) values ('fine_suggestions_from', current_date::text)
on conflict (key) do nothing;

-- Update 5: Toranalyse
create table if not exists public.match_goal_events (
  match_id    text primary key,          -- Spiel-ID von fussball.de
  staffel     text not null,             -- Staffel-ID (Liga + Saison)
  home        text not null,
  away        text not null,
  home_score  int  not null,
  away_score  int  not null,
  goals       jsonb not null default '[]'::jsonb,  -- [{ "m": 41, "h": 1, "t": "home" }]
  duration    int  not null default 90,
  fetched_at  timestamptz not null default now()
);
create index if not exists match_goal_events_staffel on public.match_goal_events (staffel);

grant select, insert, update, delete on public.match_goal_events to anon, authenticated;
alter table public.match_goal_events enable row level security;
drop policy if exists "match_goal_events_all" on public.match_goal_events;
create policy "match_goal_events_all" on public.match_goal_events for all to anon, authenticated using (true) with check (true);

-- Update 6: Anmeldung (identisch mit migrations/006_anmeldung.sql)
create extension if not exists pgcrypto;

-- 1) Spieler ↔ Konto
alter table public.players add column if not exists user_id uuid unique references auth.users(id) on delete set null;

-- 2) Alte Namensliste entfernen – nur beim ersten Mal (solange kein Spieler ein Konto hat)
do $$
begin
  if not exists (select 1 from public.players where user_id is not null) then
    delete from public.players;
  end if;
end $$;

-- 3) Ist der angemeldete Nutzer ein aktives Teammitglied?
create or replace function public.is_member()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.players where user_id = auth.uid() and is_active);
$$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

-- 4) Selbst-Registrierung: legt den Spieler zum eigenen Konto an (Team-Code wird geprüft, falls gesetzt)
create or replace function public.join_team(p_name text, p_role text, p_squads text[], p_code text)
returns public.players
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_hash   text;
  v_player public.players;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  select * into v_player from public.players where user_id = auth.uid();
  if found then
    return v_player;
  end if;

  select value into v_hash from public.app_settings where key = 'team_code_hash';
  if coalesce(v_hash, '') <> ''
     and v_hash <> encode(digest('sg2000:' || lower(btrim(coalesce(p_code, ''))), 'sha256'), 'hex') then
    raise exception 'Falscher Team-Code';
  end if;

  if length(btrim(coalesce(p_name, ''))) < 3 then
    raise exception 'Bitte Vor- und Nachnamen angeben';
  end if;

  insert into public.players (name, role, squads, user_id)
  values (btrim(p_name), coalesce(p_role, 'MID'), coalesce(p_squads, array['1. Mannschaft']), auth.uid())
  returning * into v_player;
  return v_player;
end $$;
revoke all on function public.join_team(text, text, text[], text) from public, anon;
grant execute on function public.join_team(text, text, text[], text) to authenticated;

-- 5) Zugriffsrechte: nur noch angemeldete Teammitglieder
do $$
declare
  t   text;
  pol record;
begin
  foreach t in array array['players', 'events', 'attendances', 'social_posts', 'fine_catalog', 'fines',
                           'cash_transactions', 'app_settings', 'push_subscriptions', 'fine_dismissals'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    -- alle bisherigen Policies der Tabelle entfernen
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', pol.policyname, t);
    end loop;
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    if t = 'players' then
      -- den eigenen Eintrag darf man immer sehen (auch wenn deaktiviert)
      execute 'create policy "players_select_member" on public.players for select to authenticated using (user_id = auth.uid() or public.is_member())';
      execute 'create policy "players_write_member" on public.players for insert to authenticated with check (public.is_member())';
      execute 'create policy "players_update_member" on public.players for update to authenticated using (public.is_member()) with check (public.is_member())';
      execute 'create policy "players_delete_member" on public.players for delete to authenticated using (public.is_member())';
    else
      execute format('create policy "%s_member" on public.%I for all to authenticated using (public.is_member()) with check (public.is_member())', t, t);
    end if;
  end loop;
end $$;

-- 6) Uploads (Spielerfotos, Grafiken) nur noch für Teammitglieder; Anzeigen bleibt öffentlich (Bild-Links)
drop policy if exists "social_media_upload" on storage.objects;
create policy "social_media_upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'social-media' and public.is_member());
drop policy if exists "social_media_update" on storage.objects;
create policy "social_media_update" on storage.objects
  for update to authenticated using (bucket_id = 'social-media' and public.is_member())
  with check (bucket_id = 'social-media' and public.is_member());

drop policy if exists "player_photos_insert" on storage.objects;
create policy "player_photos_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'player-photos' and public.is_member());
drop policy if exists "player_photos_update" on storage.objects;
create policy "player_photos_update" on storage.objects
  for update to authenticated using (bucket_id = 'player-photos' and public.is_member())
  with check (bucket_id = 'player-photos' and public.is_member());
drop policy if exists "player_photos_delete" on storage.objects;
create policy "player_photos_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'player-photos' and public.is_member());

-- Die Toranalyse (match_goal_events) bleibt unverändert: öffentliche fussball.de-Daten.

-- 7) Für den Registrierungsbildschirm: Muss ein Team-Code eingegeben werden? (verrät den Code nicht)
create or replace function public.team_code_required()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select value from public.app_settings where key = 'team_code_hash'), '') <> '';
$$;
revoke all on function public.team_code_required() from public;
grant execute on function public.team_code_required() to anon, authenticated;

-- Update 7: Funktion im Team (identisch mit migrations/007_funktion.sql)
alter table public.players add column if not exists staff_function text;
alter table public.players drop constraint if exists players_staff_function_valid;
alter table public.players add constraint players_staff_function_valid
  check (staff_function is null or staff_function in ('SPIELERTRAINER', 'TRAINER', 'CO_TRAINER', 'TORWARTTRAINER', 'BETREUER'));

-- Registrierung: Funktion gleich mit anlegen (alte Variante ohne Funktion ersetzen)
drop function if exists public.join_team(text, text, text[], text);
create or replace function public.join_team(p_name text, p_role text, p_squads text[], p_code text, p_function text default null)
returns public.players
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_hash   text;
  v_player public.players;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  select * into v_player from public.players where user_id = auth.uid();
  if found then
    return v_player;
  end if;

  select value into v_hash from public.app_settings where key = 'team_code_hash';
  if coalesce(v_hash, '') <> ''
     and v_hash <> encode(digest('sg2000:' || lower(btrim(coalesce(p_code, ''))), 'sha256'), 'hex') then
    raise exception 'Falscher Team-Code';
  end if;

  if length(btrim(coalesce(p_name, ''))) < 3 then
    raise exception 'Bitte Vor- und Nachnamen angeben';
  end if;

  insert into public.players (name, role, squads, user_id, staff_function)
  values (btrim(p_name), coalesce(p_role, 'MID'), coalesce(p_squads, array['1. Mannschaft']), auth.uid(), nullif(p_function, ''))
  returning * into v_player;
  return v_player;
end $$;
revoke all on function public.join_team(text, text, text[], text, text) from public, anon;
grant execute on function public.join_team(text, text, text[], text, text) to authenticated;

-- Update 8: Verantwortlicher & Positionen (identisch mit migrations/008_verantwortlicher.sql)
-- 1) Funktion "Verantwortlicher"
alter table public.players drop constraint if exists players_staff_function_valid;
alter table public.players add constraint players_staff_function_valid
  check (staff_function is null or staff_function in
         ('VERANTWORTLICHER', 'SPIELERTRAINER', 'TRAINER', 'CO_TRAINER', 'TORWARTTRAINER', 'BETREUER'));

-- 2) Position: Abwehr/Mittelfeld/Sturm werden zu "Spieler" (FIELD)
alter table public.players drop constraint if exists players_role_check;
update public.players set role = 'FIELD' where role in ('DEF', 'MID', 'FWD');
alter table public.players add constraint players_role_check check (role in ('GK', 'FIELD', 'STAFF'));
alter table public.players alter column role set default 'FIELD';

-- 3) Registrierung: alte Positionswerte (z. B. aus einer noch offenen alten App-Version) umwandeln
create or replace function public.join_team(p_name text, p_role text, p_squads text[], p_code text, p_function text default null)
returns public.players
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_hash   text;
  v_player public.players;
  v_role   text := case when p_role in ('GK', 'STAFF') then p_role else 'FIELD' end;
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;

  select * into v_player from public.players where user_id = auth.uid();
  if found then
    return v_player;
  end if;

  select value into v_hash from public.app_settings where key = 'team_code_hash';
  if coalesce(v_hash, '') <> ''
     and v_hash <> encode(digest('sg2000:' || lower(btrim(coalesce(p_code, ''))), 'sha256'), 'hex') then
    raise exception 'Falscher Team-Code';
  end if;

  if length(btrim(coalesce(p_name, ''))) < 3 then
    raise exception 'Bitte Vor- und Nachnamen angeben';
  end if;

  insert into public.players (name, role, squads, user_id, staff_function)
  values (btrim(p_name), v_role, coalesce(p_squads, array['1. Mannschaft']), auth.uid(), nullif(p_function, ''))
  returning * into v_player;
  return v_player;
end $$;
revoke all on function public.join_team(text, text, text[], text, text) from public, anon;
grant execute on function public.join_team(text, text, text[], text, text) to authenticated;

-- Update 9: Funktion Trainer entfällt (identisch mit migrations/009_ohne_trainer.sql)
alter table public.players drop constraint if exists players_staff_function_valid;
update public.players set staff_function = 'SPIELERTRAINER' where staff_function = 'TRAINER';
alter table public.players add constraint players_staff_function_valid
  check (staff_function is null or staff_function in
         ('VERANTWORTLICHER', 'SPIELERTRAINER', 'CO_TRAINER', 'TORWARTTRAINER', 'BETREUER'));

-- Update 10: Kassenwart-Recht & Vormerkungen (identisch mit migrations/010_kassenwart_strafen.sql, ohne Namen)
-- 1) Kassenwart-Recht am Spieler
alter table public.players add column if not exists is_cashier boolean not null default false;

-- 2) Vormerkungen
create table if not exists public.pending_cashiers (
  name text primary key
);

create table if not exists public.fine_imports (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  title         text not null,
  amount_cents  integer not null check (amount_cents >= 0),
  fine_date     date not null,
  fine_id       uuid references public.fines(id) on delete set null,
  linked_at     timestamptz,
  created_at    timestamptz not null default now(),
  unique (name, title, fine_date, amount_cents)
);

grant select, insert, update, delete on public.pending_cashiers, public.fine_imports to authenticated;
revoke all on public.pending_cashiers, public.fine_imports from anon;
alter table public.pending_cashiers enable row level security;
alter table public.fine_imports enable row level security;
drop policy if exists "pending_cashiers_member" on public.pending_cashiers;
create policy "pending_cashiers_member" on public.pending_cashiers for all to authenticated
  using (public.is_member()) with check (public.is_member());
drop policy if exists "fine_imports_member" on public.fine_imports;
create policy "fine_imports_member" on public.fine_imports for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- 3) Passt ein vorgemerkter Name zu einem Spieler?
create or replace function public.name_matches(listed text, player_name text)
returns boolean
language sql immutable
as $$
  select case
    when position(' ' in btrim(listed)) > 0 then lower(btrim(listed)) = lower(btrim(player_name))
    else lower(btrim(listed)) = lower(split_part(btrim(player_name), ' ', 1))
  end;
$$;

-- 4) Beim Anlegen / Umbenennen eines Spielers: Kassenwart-Recht setzen …
create or replace function public.apply_pending_cashier()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.pending_cashiers c where public.name_matches(c.name, new.name)) then
    new.is_cashier := true;
  end if;
  return new;
end $$;

drop trigger if exists players_pending_cashier on public.players;
create trigger players_pending_cashier
  before insert or update of name on public.players
  for each row execute function public.apply_pending_cashier();

-- … und vorgemerkte Strafen zuordnen
create or replace function public.apply_fine_imports()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  r record;
  v_fine uuid;
begin
  for r in
    select * from public.fine_imports i
    where i.fine_id is null and i.linked_at is null and public.name_matches(i.name, new.name)
    order by i.fine_date
  loop
    insert into public.fines (player_id, catalog_id, title, amount_cents, fine_date, status, notified_at)
    values (new.id, (select id from public.fine_catalog where name = r.title), r.title, r.amount_cents, r.fine_date, 'OPEN', now())
    returning id into v_fine;
    update public.fine_imports set fine_id = v_fine, linked_at = now() where id = r.id;
  end loop;
  return null;
end $$;

drop trigger if exists players_fine_imports on public.players;
create trigger players_fine_imports
  after insert or update of name on public.players
  for each row execute function public.apply_fine_imports();

-- Die Namen (Kassenwarte, offene Strafen) stehen NICHT hier im öffentlichen Projekt.
-- Sie werden mit einer separaten Datei eingetragen, die nur der Verein hat.
