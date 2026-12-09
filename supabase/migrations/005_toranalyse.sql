-- =====================================================================
--  SG 2000 – Update 5: Toranalyse (Tore nach Spielminute)
--  Zwischenspeicher für die Torminuten aus den Spielberichten von fussball.de,
--  damit jedes Spiel nur einmal abgerufen werden muss.
--  Im Supabase SQL Editor ausführen (idempotent).
-- =====================================================================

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
