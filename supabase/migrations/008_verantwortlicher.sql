-- =====================================================================
--  SG 2000 Eschelbach – Update 8: Funktion "Verantwortlicher"
--  Im Supabase SQL Editor ausführen (idempotent).
-- =====================================================================

alter table public.players drop constraint if exists players_staff_function_valid;
alter table public.players add constraint players_staff_function_valid
  check (staff_function is null or staff_function in
         ('VERANTWORTLICHER', 'SPIELERTRAINER', 'TRAINER', 'CO_TRAINER', 'TORWARTTRAINER', 'BETREUER'));
