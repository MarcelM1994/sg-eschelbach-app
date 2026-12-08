-- =====================================================================
--  Beispieldaten für die SG 2000 Eschelbach (fiktive Spieler & Gegner)
--  Nach schema.sql im SQL Editor ausführen. Termine liegen relativ zu
--  "heute", damit die App sofort sinnvoll testbar ist.
--  Erneutes Ausführen entfernt vorher die alten Seed-Termine.
-- =====================================================================

-- ---------- Spieler (nur wenn noch keine vorhanden) ----------
do $$
begin
  if not exists (select 1 from public.players) then
    insert into public.players (name, role, squads) values
      -- 1. Mannschaft
      ('Jonas Keller',      'GK',  '{"1. Mannschaft"}'),
      ('Tim Brandt',        'DEF', '{"1. Mannschaft"}'),
      ('Lukas Weber',       'DEF', '{"1. Mannschaft"}'),
      ('Felix Hartmann',    'DEF', '{"1. Mannschaft"}'),
      ('Niklas Schuster',   'DEF', '{"1. Mannschaft"}'),
      ('David Lang',        'MID', '{"1. Mannschaft"}'),
      ('Marco Seitz',       'MID', '{"1. Mannschaft"}'),
      ('Kevin Roth',        'MID', '{"1. Mannschaft"}'),
      ('Simon Wolf',        'MID', '{"1. Mannschaft"}'),
      ('Jannik Frey',       'FWD', '{"1. Mannschaft"}'),
      ('Dominik Bauer',     'FWD', '{"1. Mannschaft"}'),
      -- Pendler (beide Teams)
      ('Patrick Engel',     'GK',  '{"1. Mannschaft","2. Mannschaft"}'),
      ('Florian Maier',     'DEF', '{"1. Mannschaft","2. Mannschaft"}'),
      ('Sebastian Kraus',   'MID', '{"1. Mannschaft","2. Mannschaft"}'),
      ('Moritz Becker',     'FWD', '{"1. Mannschaft","2. Mannschaft"}'),
      -- 2. Mannschaft
      ('Andreas Vogt',      'GK',  '{"2. Mannschaft"}'),
      ('Christian Huber',   'DEF', '{"2. Mannschaft"}'),
      ('Daniel Fuchs',      'DEF', '{"2. Mannschaft"}'),
      ('Benjamin Schäfer',  'DEF', '{"2. Mannschaft"}'),
      ('Manuel Ziegler',    'MID', '{"2. Mannschaft"}'),
      ('Philipp Graf',      'MID', '{"2. Mannschaft"}'),
      ('Tobias Kern',       'MID', '{"2. Mannschaft"}'),
      ('Stefan Haas',       'FWD', '{"2. Mannschaft"}'),
      ('Marcel Ott',        'FWD', '{"2. Mannschaft"}'),
      -- Trainerteam
      ('Trainer Thomas Brenner', 'STAFF', '{"1. Mannschaft"}'),
      ('Trainer Uwe Kling',      'STAFF', '{"2. Mannschaft"}');
  end if;
end $$;

-- ---------- Alte Seed-Termine entfernen ----------
delete from public.events where external_source_id like 'seed-%';

-- Hilfsfunktion: Berliner Ortszeit → timestamptz
create or replace function pg_temp.berlin(d date, t time)
returns timestamptz language sql stable as $$
  select (d + t) at time zone 'Europe/Berlin'
$$;

-- ---------- Trainings: Di + Do 19:00, von vor 2 Wochen bis in 4 Wochen ----------
with weeks as (
  select (date_trunc('week', (now() at time zone 'Europe/Berlin'))::date + (w * 7)) as monday, w
  from generate_series(-2, 4) as w
), days as (
  select monday + 1 as d, w, 'Di' as wd from weeks
  union all
  select monday + 3 as d, w, 'Do' as wd from weeks
)
insert into public.events (title, event_type, squad, starts_at, meet_at, location, external_source_id)
select 'Training', 'TRAINING', 'BOTH',
       pg_temp.berlin(d, '19:00'), pg_temp.berlin(d, '18:45'),
       'Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach',
       'seed-training-' || to_char(d, 'YYYYMMDD')
from days;

-- ---------- Spiele (Sonntage) ----------
with base as (
  select date_trunc('week', (now() at time zone 'Europe/Berlin'))::date + 6 as sunday
), games (week_offset, squad, opponent, is_home, competition, kickoff, hs, as_, status) as (
  values
    (-2, '1. Mannschaft', 'FC Musterbach',        true,  'Kreisliga',        time '15:00', 3, 1, 'FINISHED'),
    (-2, '2. Mannschaft', 'FC Musterbach II',     true,  'Kreisklasse A',    time '13:00', 1, 1, 'FINISHED'),
    (-1, '1. Mannschaft', 'TSV Beispielhausen',   false, 'Kreisliga',        time '14:30', 0, 2, 'FINISHED'),
    (-1, '2. Mannschaft', 'TSV Beispielhausen II',false, 'Kreisklasse A',    time '12:45', 2, 4, 'FINISHED'),
    ( 0, '1. Mannschaft', 'SV Waldstetten',       true,  'Kreisliga',        time '15:00', null, null, 'SCHEDULED'),
    ( 0, '2. Mannschaft', 'SV Waldstetten II',    true,  'Kreisklasse A',    time '13:00', null, null, 'SCHEDULED'),
    ( 1, '1. Mannschaft', 'VfB Talheim',          false, 'Kreispokal',       time '14:30', null, null, 'SCHEDULED'),
    ( 1, '2. Mannschaft', 'SpVgg Bergfeld II',    true,  'Kreisklasse A',    time '13:00', null, null, 'SCHEDULED'),
    ( 2, '1. Mannschaft', 'FV Lindenau',          true,  'Kreisliga',        time '15:00', null, null, 'SCHEDULED'),
    ( 3, '2. Mannschaft', 'TSG Kirchberg II',     false, 'Kreisklasse A',    time '12:45', null, null, 'SCHEDULED')
)
insert into public.events (title, event_type, squad, competition, starts_at, meet_at, location,
                           opponent, is_home, home_score, away_score, match_status, external_source_id)
select
  case when g.is_home then 'SG Eschelbach – ' || g.opponent else g.opponent || ' – SG Eschelbach' end,
  'MATCH', g.squad, g.competition,
  pg_temp.berlin(b.sunday + g.week_offset * 7, g.kickoff),
  pg_temp.berlin(b.sunday + g.week_offset * 7, g.kickoff) - interval '60 minutes',
  case when g.is_home then 'Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach'
       else 'Sportplatz ' || regexp_replace(g.opponent, '^(FC|TSV|SV|VfB|FV|SpVgg|TSG) | II$', '', 'g') end,
  g.opponent, g.is_home,
  case when g.is_home then g.hs else g.as_ end,
  case when g.is_home then g.as_ else g.hs end,
  g.status,
  'seed-match-' || replace(g.squad, ' ', '') || '-' || g.week_offset
from games g cross join base b;

-- Hinweis: hs/as_ in der Liste oben = Tore SG / Tore Gegner.

-- ---------- Ein paar Rückmeldungen für die nächsten Termine ----------
insert into public.attendances (event_id, player_id, status, reason)
select e.id, p.id,
       case
         when abs(hashtext(p.name || e.id::text)) % 10 < 6 then 'YES'
         when abs(hashtext(p.name || e.id::text)) % 10 < 8 then 'MAYBE'
         else 'NO'
       end,
       case when abs(hashtext(p.name || e.id::text)) % 10 >= 8
            then (array['Arbeit', 'Urlaub', 'Verletzt (Knie)', 'Familienfeier'])[1 + abs(hashtext(p.name)) % 4]
       end
from public.events e
join public.players p
  on p.is_active
 and p.role <> 'STAFF'
 and (e.squad = 'BOTH' or e.squad = any (p.squads))
where e.external_source_id like 'seed-%'
  and e.starts_at between now() - interval '1 day' and now() + interval '8 days'
  and abs(hashtext(p.name)) % 4 <> 0          -- ein Teil hat noch nicht geantwortet
on conflict (event_id, player_id) do nothing;
