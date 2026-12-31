-- =====================================================================
--  SG 2000 Eschelbach – Update 10: Kassenwarte & offene Strafen übernehmen
--  Im Supabase SQL Editor ausführen (idempotent).
--
--  Die Spieler registrieren sich erst nach und nach. Deshalb werden
--  Kassenwarte und offene Strafen hier VORGEMERKT (nach Namen) und
--  automatisch zugeordnet, sobald sich jemand mit passendem Namen
--  registriert (oder seinen Namen im Profil entsprechend ändert).
--  Steht nur ein Vorname in der Liste, zählt der Vorname.
-- =====================================================================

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
