-- Testspiel Kronau 13.02.2027 stand doppelt: von Hand eingetragen und von fussball.de.
-- Den von Hand eingetragenen Termin entfernen; der fussball.de-Termin (mit genauer Adresse) bleibt.
-- Zu-/Absagen für den entfernten Termin werden vorher auf den fussball.de-Termin übertragen.
begin;

with alt as (
  select id from public.events
  where external_source_id is null and event_type = 'MATCH'
    and (starts_at at time zone 'Europe/Berlin')::date = '2027-02-13' and opponent = 'Kronau'
), neu as (
  select id from public.events
  where external_source_id like 'fussballde:%' and event_type = 'MATCH'
    and (starts_at at time zone 'Europe/Berlin')::date = '2027-02-13' and opponent ilike '%Kronau%'
  limit 1
)
insert into public.attendances (event_id, player_id, status, reason, updated_at)
select (select id from neu), a.player_id, a.status, a.reason, a.updated_at
from public.attendances a
where a.event_id in (select id from alt) and exists (select 1 from neu)
on conflict (event_id, player_id) do nothing;

delete from public.events
where external_source_id is null and event_type = 'MATCH'
  and (starts_at at time zone 'Europe/Berlin')::date = '2027-02-13' and opponent = 'Kronau'
  and exists (select 1 from public.events e where e.external_source_id like 'fussballde:%'
              and (e.starts_at at time zone 'Europe/Berlin')::date = '2027-02-13' and e.opponent ilike '%Kronau%');

commit;

select to_char(starts_at at time zone 'Europe/Berlin', 'DD.MM. HH24:MI') as termin, title as titel, location as ort
from public.events where (starts_at at time zone 'Europe/Berlin')::date = '2027-02-13';
