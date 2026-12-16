-- A rower can upload their own monitor photos and selfies (2026-12-16).
-- Staging has had these two rules since they were made by hand in its dashboard, so they were in no
-- file and a new project was set up without them: every post failed with "new row violates row-level
-- security policy". The same rules as staging's, word for word. Safe to run again.

begin;

drop policy if exists monitors_own_folder_insert on storage.objects;
create policy monitors_own_folder_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'monitors' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists selfies_own_folder_insert on storage.objects;
create policy selfies_own_folder_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);

commit;
