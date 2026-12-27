-- =====================================================================
--  SG 2000 Eschelbach – Update 8: Funktion "Verantwortlicher",
--  Position nur noch Torwart / Spieler / Kein Spieler
--  Im Supabase SQL Editor ausführen (idempotent).
-- =====================================================================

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
