-- =====================================================================
--  SG 2000 Eschelbach – Update 6: Anmeldung (Supabase Auth)
--  Im Supabase SQL Editor ausführen (idempotent).
--
--  * Jeder Spieler hat ein eigenes Konto (E-Mail + Passwort) und legt
--    sich bei der Registrierung selbst mit seinem Namen an.
--  * Alle Daten sind nur noch für angemeldete Teammitglieder lesbar
--    und änderbar. Die Serverfunktionen (Vercel) brauchen dafür
--    SUPABASE_SERVICE_ROLE_KEY.
--  * Die bisher importierte Namensliste wird beim ersten Ausführen
--    entfernt (nur solange sich noch niemand registriert hat).
-- =====================================================================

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
