-- =====================================================================
--  SG 2000 – Update 3: Spielerprofile (Geburtstag, Foto)
--  Im Supabase SQL Editor ausführen (idempotent).
-- =====================================================================

alter table public.players add column if not exists birthday date;
alter table public.players add column if not exists show_birth_year boolean not null default false;
alter table public.players add column if not exists photo_url text;
alter table public.players add column if not exists shirt_number smallint;
-- Zeitpunkt der Einwilligung in die Veröffentlichung von Foto/Geburtstag in der App
alter table public.players add column if not exists profile_consent_at timestamptz;

-- Öffentlicher Bucket für Spielerfotos (werden in der App verkleinert, ohne Metadaten hochgeladen)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', true, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "player_photos_read" on storage.objects;
create policy "player_photos_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'player-photos');
drop policy if exists "player_photos_insert" on storage.objects;
create policy "player_photos_insert" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'player-photos');
drop policy if exists "player_photos_update" on storage.objects;
create policy "player_photos_update" on storage.objects
  for update to anon, authenticated using (bucket_id = 'player-photos') with check (bucket_id = 'player-photos');
drop policy if exists "player_photos_delete" on storage.objects;
create policy "player_photos_delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'player-photos');
