-- Coaches can enter a rower's test score (coach web app, Phase 3, "Add a test score"). Run once in the
-- Supabase SQL editor, staging first. Safe to run again.
--
-- A coach types in a score for a rower in their club (a distance, a time and the day it was rowed). It is
-- stored as that rower's declared best (declared_bests, decision 64), so the existing triggers
-- (2026-12-11-entered-bests.sql) put it on the test leaderboards marked ENTERED when it is one of the
-- standard tests, and the Pace Engine counts it like the rower's own typed-in bests. It is never a PB:
-- that still needs a monitor photo.
--
-- entered_by records who typed it (null for a rower's own). The rower's app saves its bests by deleting
-- and re-inserting its own rows, so a best the rower re-saves goes back to entered_by null.
--
-- declared_bests has no unique key besides id, so "upsert" here means one row per rower and distance:
-- the coach's score replaces the rower's best at that distance (an existing row is changed in place,
-- keeping its id; any duplicate rows at that distance are removed).
--
-- The same limits as the table (and so as the rower's own Your bests): distance 100 to 100,000 m, time
-- 10 seconds to 10 hours. The day can't be in the future (one day of slack for time zones ahead of the server).

begin;

alter table declared_bests
  add column if not exists entered_by uuid null references profiles(id) on delete set null;

create or replace function coach_set_declared_best(p_user uuid, p_distance_m int, p_duration_ms int, p_on date)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not coaches_rower(p_user) then
    raise exception 'You can only add scores for rowers you coach.';
  end if;
  if p_distance_m is null or p_distance_m < 100 or p_distance_m > 100000 then
    raise exception 'The distance must be between 100 and 100,000 metres.';
  end if;
  if p_duration_ms is null or p_duration_ms < 10000 or p_duration_ms > 36000000 then
    raise exception 'The time must be between 10 seconds and 10 hours.';
  end if;
  if p_on is null or p_on > current_date + 1 then
    raise exception 'The date can''t be in the future.';
  end if;

  select id into v_id from declared_bests
   where user_id = p_user and distance_m = p_distance_m
   order by created_at, id limit 1;

  if v_id is null then
    insert into declared_bests (user_id, distance_m, time_ms, set_on, entered_by)
    values (p_user, p_distance_m, p_duration_ms, p_on, auth.uid());
  else
    update declared_bests
       set time_ms = p_duration_ms, set_on = p_on, entered_by = auth.uid()
     where id = v_id;
    delete from declared_bests
     where user_id = p_user and distance_m = p_distance_m and id <> v_id;
  end if;
end $$;

revoke all on function coach_set_declared_best(uuid, int, int, date) from public, anon;
grant execute on function coach_set_declared_best(uuid, int, int, date) to authenticated;

commit;

-- The API sees the new function straight away.
notify pgrst, 'reload schema';
