-- =====================================================================
--  SG 2000 Eschelbach – Update 9: Funktion "Trainer" entfällt
--  (es gibt nur einen Spielertrainer). Im SQL Editor ausführen (idempotent).
-- =====================================================================

alter table public.players drop constraint if exists players_staff_function_valid;
update public.players set staff_function = 'SPIELERTRAINER' where staff_function = 'TRAINER';
alter table public.players add constraint players_staff_function_valid
  check (staff_function is null or staff_function in
         ('VERANTWORTLICHER', 'SPIELERTRAINER', 'CO_TRAINER', 'TORWARTTRAINER', 'BETREUER'));
