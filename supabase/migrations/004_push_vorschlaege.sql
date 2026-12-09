-- =====================================================================
--  SG 2000 – Update 4: Push-Benachrichtigungen & Strafen-Vorschläge
--  Im Supabase SQL Editor ausführen (idempotent).
-- =====================================================================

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
