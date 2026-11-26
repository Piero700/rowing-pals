-- Erg photos (decision 111, 2026-11-26). Run once in the Supabase SQL editor, staging first,
-- BEFORE installing the build that needs it. Safe to run again.
--
-- A piece can now hold several monitor photos (the next screens of one workout):
--   * segments.screen_photo_paths — the storage paths of the photos after the first
--     (<user>/<session>/<position>-<screen>.jpg in the monitors bucket); null when there is one.
--   * segments.rep_rates — each posted rep's rate, in the order of rep_times_ms, 0 where the
--     monitor's rate didn't read; null unless the piece is an interval workout with reps.
-- Both are nullable, so every earlier segment stays as it is. The monitors bucket's policies
-- already cover anything in the owner's folder.

begin;

alter table segments add column if not exists screen_photo_paths text[];
alter table segments add column if not exists rep_rates int[];

commit;

-- The API sees the new columns straight away.
notify pgrst, 'reload schema';
