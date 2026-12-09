-- =====================================================================
--  SG 2000 Eschelbach – Update 2: Strafenkatalog & Mannschaftskasse
--  Im Supabase SQL Editor ausführen (idempotent, mehrfach ausführbar).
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
