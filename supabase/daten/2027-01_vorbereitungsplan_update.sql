-- =====================================================================
--  Vorbereitungsplan Winter 2026/2027 – aktualisierte Fassung
--  Im Supabase SQL Editor ausführen. Kann gefahrlos mehrfach laufen.
--
--  Änderungen gegenüber dem alten Plan:
--   * entfallen: Training Fr 22.01., Biathlon/Spinning Sa 23.01.,
--                Training Mi 27.01., Fr 29.01., Fr 12.02., Fr 19.02.
--   * neu:       Training Do 21.01., 28.01., 11.02., 18.02. – 19:45 Uhr in Zuzenhausen
--                Testspiel Mi 27.01. gegen Östringen 2 – 19:00 Uhr in Eschelbach
--  Alle anderen Termine und die Punktspiele (von fussball.de) bleiben unverändert.
-- =====================================================================

begin;

-- 1) Entfallene Termine löschen (nur von Hand angelegte, nicht die von fussball.de)
delete from public.events
where external_source_id is null
  and (
    (event_type = 'TRAINING'
     and (starts_at at time zone 'Europe/Berlin')::date in ('2027-01-22', '2027-01-27', '2027-01-29', '2027-02-12', '2027-02-19'))
    or (event_type = 'OTHER'
     and (starts_at at time zone 'Europe/Berlin')::date = '2027-01-23'
     and title ilike '%biathlon%')
  );

-- 2) Neue Donnerstags-Trainings in Zuzenhausen (Treffpunkt wie bei den übrigen Trainings)
with ref as (
  select squad, starts_at - meet_at as meet_offset
  from public.events
  where event_type = 'TRAINING' and external_source_id is null
    and (starts_at at time zone 'Europe/Berlin')::date = '2027-01-18'
  limit 1
)
insert into public.events (title, event_type, squad, starts_at, meet_at, location)
select 'Training', 'TRAINING', coalesce((select squad from ref), 'BOTH'), t.ts, t.ts - (select meet_offset from ref),
       'Sportplatz Zuzenhausen, 74939 Zuzenhausen'
from (values
  (timestamp '2027-01-21 19:45' at time zone 'Europe/Berlin'),
  (timestamp '2027-01-28 19:45' at time zone 'Europe/Berlin'),
  (timestamp '2027-02-11 19:45' at time zone 'Europe/Berlin'),
  (timestamp '2027-02-18 19:45' at time zone 'Europe/Berlin')
) as t(ts)
where not exists (
  select 1 from public.events e
  where e.event_type = 'TRAINING' and e.starts_at = t.ts
);

-- 3) Neues Testspiel gegen Östringen 2 (Heimspiel, Treffpunkt 1 h 15 min vorher)
with home as (
  select location from public.events
  where event_type = 'TRAINING' and external_source_id is null
    and (starts_at at time zone 'Europe/Berlin')::date = '2027-01-18'
  limit 1
), t as (select timestamp '2027-01-27 19:00' at time zone 'Europe/Berlin' as ts)
insert into public.events (title, event_type, squad, competition, starts_at, meet_at, location, opponent, is_home)
select 'SG 2000 Eschelbach – Östringen 2', 'MATCH', '1. Mannschaft', 'Testspiel', t.ts, t.ts - interval '75 minutes',
       coalesce((select location from home), 'Sportplatz Eschelbach, Eichtersheimer Str. 5, 74889 Sinsheim-Eschelbach'),
       'Östringen 2', true
from t
where not exists (
  select 1 from public.events e
  where e.event_type = 'MATCH' and e.opponent = 'Östringen 2' and e.starts_at = t.ts
);

commit;

-- 4) Kontrolle: alle Termine der Vorbereitung
select to_char(starts_at at time zone 'Europe/Berlin', 'Dy DD.MM. HH24:MI') as termin,
       event_type as art, squad as mannschaft, title as titel, location as ort
from public.events
where starts_at >= '2027-01-18' and starts_at < '2027-03-15'
order by starts_at;
