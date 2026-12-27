-- =====================================================================
--  SG 2000 Eschelbach – Update 7: Funktion im Team (zusätzlich zur Position)
--  Im Supabase SQL Editor ausführen (idempotent).
--  Beispiel: Position Torwart + Funktion Co-Trainer.
-- =====================================================================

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
