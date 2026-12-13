-- Coaches can enter a rower's test score (coach web app, Phase 3, "Add a test score"). Run once in the
-- Supabase SQL editor, staging first. Safe to run again.
--
-- A coach types in a score for a rower in their club (a distance, a time and the day it was rowed). It is
-- stored as that rower's declared best (declared_bests, decision 64), so the existing triggers
-- (2026-12-11-entered-bests.sql) put it on the test leaderboards marked ENTERED when it is one of the
-- standard tests, and the Pace Engine counts it like the rower's own typed-in bests. It is never a PB:
-- that still needs a monitor photo.
--
-- WHAT IT REPLACES. declared_bests has no unique key besides id, so "upsert" is by test, using
-- entered_test_key (the same rule that decides which board a best goes on):
--   - a standard test (500m, 1k, 2k, 5k, 6k, 10k, 4min, 30min, 60min): the rower's best for THAT test is replaced
--     (changed in place, keeping its id; duplicates for the same test are removed). A 30 minute score
--     never touches "7,500 m in 27:xx"; a 2k score never touches a timed best.
--   - not a standard test: only a best with the same distance AND the same time is replaced (in effect it
--     only re-dates it); otherwise a new row is added. Free-form scores at one distance are separate bests,
--     so a different time must not overwrite the rower's own.
--
-- entered_by records who typed a score (null for the rower's own).
--   - Only the coach functions can set it (they raise the transaction-local setting rp.coach_entry).
--   - Any other write cannot forge it. An update can set it to null (that is what the foreign key's
--     "on delete set null" does when a coach's account goes) but never to a different value, and changing
--     the distance or the time clears it (a changed score is no longer the coach's). An insert gets a mark
--     back only if a row with the SAME id, distance and time was just deleted and that coach still exists:
--     the rower's app saves bests by deleting all its rows and re-inserting them, keeping the id of each
--     unchanged one. Deleting a row stashes its mark (with its distance and time) in entered_marks; the
--     stash goes when the coach's account does. Task 3.2's Swift save therefore needs NO change as long as it
--     keeps the ids of unchanged rows (it does: `kept?.id ?? UUID()`).
--   - A coach's delete (coach_delete_declared_best) removes the row and its mark. Deleting the row also
--     deletes its entered_results (on delete cascade).
--
-- The same limits as the table (and so as the rower's own Your bests): distance 100 to 100,000 m, time
-- 10 seconds to 10 hours. The day is from 2000-01-01 to tomorrow (one day of slack for time zones ahead
-- of the server).

begin;

alter table declared_bests
  add column if not exists entered_by uuid null references profiles(id) on delete set null;

-- Marks of removed rows, waiting for the same row (id, distance, time) to be re-inserted. Nobody reads or
-- writes it directly. It goes with the coach's account.
create table if not exists entered_marks (
  declared_best_id uuid primary key,
  entered_by       uuid not null references profiles(id) on delete cascade,
  distance_m       int,
  time_ms          bigint,
  created_at       timestamptz not null default now()
);
alter table entered_marks enable row level security;
revoke all on entered_marks from anon, authenticated;

create or replace function declared_bests_guard_entered_by()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_by uuid;
begin
  if coalesce(current_setting('rp.coach_entry', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.entered_by is not null and new.entered_by is distinct from old.entered_by then
      new.entered_by := old.entered_by;               -- no forging; null is always allowed
    end if;
    if new.distance_m is distinct from old.distance_m or new.time_ms is distinct from old.time_ms then
      new.entered_by := null;                         -- a changed score is the rower's own
    end if;
  else
    select entered_by into v_by from entered_marks
     where declared_best_id = new.id and distance_m = new.distance_m and time_ms = new.time_ms;
    delete from entered_marks where declared_best_id = new.id;
    if v_by is not null and not exists (select 1 from profiles where id = v_by) then
      v_by := null;
    end if;
    new.entered_by := v_by;
  end if;
  return new;
end $$;
drop trigger if exists declared_bests_guard_entered_by on declared_bests;
create trigger declared_bests_guard_entered_by before insert or update on declared_bests
  for each row execute function declared_bests_guard_entered_by();

create or replace function declared_bests_stash_entered_by()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.entered_by is not null
     and coalesce(current_setting('rp.coach_entry', true), '') <> 'on'
     and exists (select 1 from profiles where id = old.user_id) then   -- not an account deletion
    insert into entered_marks (declared_best_id, entered_by, distance_m, time_ms)
    values (old.id, old.entered_by, old.distance_m, old.time_ms)
    on conflict (declared_best_id) do update
      set entered_by = excluded.entered_by, distance_m = excluded.distance_m, time_ms = excluded.time_ms;
  end if;
  return old;
end $$;
drop trigger if exists declared_bests_stash_entered_by on declared_bests;
create trigger declared_bests_stash_entered_by before delete on declared_bests
  for each row execute function declared_bests_stash_entered_by();

create or replace function coach_set_declared_best(p_user uuid, p_distance_m int, p_duration_ms int, p_on date)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_key text;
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
  if p_on is null or p_on < date '2000-01-01' or p_on > current_date + 1 then
    raise exception 'The date must be between 1 January 2000 and today.';
  end if;

  perform set_config('rp.coach_entry', 'on', true);
  v_key := entered_test_key(p_distance_m, p_duration_ms::bigint);

  select id into v_id from declared_bests
   where user_id = p_user
     and case when v_key is not null
              then entered_test_key(distance_m, time_ms) = v_key
              else distance_m = p_distance_m and time_ms = p_duration_ms end
   order by created_at, id limit 1;

  if v_id is null then
    insert into declared_bests (user_id, distance_m, time_ms, set_on, entered_by)
    values (p_user, p_distance_m, p_duration_ms, p_on, auth.uid());
  else
    update declared_bests
       set distance_m = p_distance_m, time_ms = p_duration_ms, set_on = p_on, entered_by = auth.uid()
     where id = v_id;
    delete from declared_bests
     where user_id = p_user and id <> v_id
       and case when v_key is not null
                then entered_test_key(distance_m, time_ms) = v_key
                else distance_m = p_distance_m and time_ms = p_duration_ms end;
  end if;
  perform set_config('rp.coach_entry', 'off', true);
end $$;

revoke all on function coach_set_declared_best(uuid, int, int, date) from public, anon;
grant execute on function coach_set_declared_best(uuid, int, int, date) to authenticated;

-- A coach removes a rower's best (a rower without an iPhone asks their coach).
create or replace function coach_delete_declared_best(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
begin
  select user_id into v_user from declared_bests where id = p_id;
  if v_user is null then
    raise exception 'That score no longer exists.';
  end if;
  if auth.uid() is null or not coaches_rower(v_user) then
    raise exception 'You can only delete scores for rowers you coach.';
  end if;
  perform set_config('rp.coach_entry', 'on', true);
  delete from declared_bests where id = p_id;   -- its entered_results go with it (on delete cascade)
  delete from entered_marks where declared_best_id = p_id;
  perform set_config('rp.coach_entry', 'off', true);
end $$;

revoke all on function coach_delete_declared_best(uuid) from public, anon;
grant execute on function coach_delete_declared_best(uuid) to authenticated;

commit;

-- The API sees the new functions straight away.
notify pgrst, 'reload schema';
