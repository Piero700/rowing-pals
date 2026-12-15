-- Web review, Phase 3 (decision 133): notes on Available, who is coming, and planning a week quicker. Run once in the
-- Supabase SQL editor, staging first, after 2026-12-15-boat-changed.sql. Safe to run again.
-- Spec: docs/superpowers/specs/2026-12-15-web-review-phase-3-design.md, Part 1.
--
--   1. A note with Available, or Yes to a race, is kept. Only coaches and the rower read it, as with a reason.
--   2. Rowers see how many are coming to their sessions, and who. Never who can't, a reason or a note.
--   3. A session moved to another day asks again: its answers go. A new time on the same day keeps them.
--   4. Coaches copy sessions to the week after, move one to another day, and repeat one every week.

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'session_boats' and column_name = 'last_sent_at') then
    raise exception 'Run 2026-12-15-boat-changed.sql first, then this file.';
  end if;
end $$;

-- MARK: - 1. Notes with any answer

-- As in 2026-10-16-calendar.sql, keeping what was written with Available too.
create or replace function respond_practice(p_practice uuid, p_answer text, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row practices;
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null or v_row.cancelled then raise exception 'That practice isn''t on any more.'; end if;
  if not practice_is_for_me(p_practice) then raise exception 'That practice isn''t for you.'; end if;
  if now() >= v_row.starts_at then raise exception 'That practice has started: your answer can''t change now.'; end if;
  if p_answer is not null and p_answer not in ('going', 'cant') then raise exception 'Answer Available or Can''t.'; end if;
  insert into attendance_responses as r (practice_id, user_id, answer, reason, updated_at)
  values (p_practice, auth.uid(), p_answer,
          case when p_answer is not null then nullif(btrim(coalesce(p_reason, '')), '') end, now())
  on conflict (practice_id, user_id) do update
    set answer = excluded.answer, updated_at = now(),
        -- Older iPhone versions send the last answer's words with a new one: a note isn't a reason.
        reason = case when r.answer is distinct from excluded.answer and r.reason = excluded.reason then null else excluded.reason end;
end $$;

-- As in 2026-10-16-calendar.sql: checking in counts as Available. A note given with Available stays; a reason for Can't goes.
create or replace function check_in_practice(p_practice uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row practices;
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null or v_row.cancelled then raise exception 'That practice isn''t on any more.'; end if;
  if not practice_is_for_me(p_practice) then raise exception 'That practice isn''t for you.'; end if;
  if now() < v_row.starts_at - interval '30 minutes' then raise exception 'Check-in opens 30 minutes before the start.'; end if;
  if now() > v_row.ends_at then raise exception 'That practice has finished.'; end if;
  insert into attendance_responses as r (practice_id, user_id, answer, checked_in_at, updated_at)
  values (p_practice, auth.uid(), 'going', now(), now())
  on conflict (practice_id, user_id) do update
    set answer = 'going', reason = case when r.answer = 'going' then r.reason end, checked_in_at = now(), updated_at = now();
end $$;

-- As in 2026-10-16-calendar.sql, keeping what was written with Yes too.
create or replace function respond_event(p_event uuid, p_answer text, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row club_events;
begin
  select * into v_row from club_events where id = p_event;
  if v_row.id is null then raise exception 'That event no longer exists.'; end if;
  if not v_row.asks_availability then raise exception 'Your coach isn''t asking about this one.'; end if;
  if not event_is_for_me(p_event) then raise exception 'That event isn''t for you.'; end if;
  if current_date > v_row.last_day then raise exception 'That event is over.'; end if;
  if p_answer is null then
    delete from event_responses where event_id = p_event and user_id = auth.uid();
    return;
  end if;
  if p_answer not in ('yes', 'no') then raise exception 'Answer Available or Can''t.'; end if;
  insert into event_responses as r (event_id, user_id, answer, reason, updated_at)
  values (p_event, auth.uid(), p_answer, nullif(btrim(coalesce(p_reason, '')), ''), now())
  on conflict (event_id, user_id) do update set answer = excluded.answer, updated_at = now(),
    reason = case when r.answer <> excluded.answer and r.reason = excluded.reason then null else excluded.reason end;
end $$;

-- As in 2026-12-15-web-phase-2.sql, keeping a note with Available. The same answer with no note keeps the rower's own.
create or replace function coach_respond_practice(p_practice uuid, p_user uuid, p_answer text, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row practices;
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null or v_row.cancelled then raise exception 'That session isn''t on any more.'; end if;
  if not is_club_coach(v_row.club_id) then raise exception 'Only your club''s coaches can answer for a rower.'; end if;
  if p_user is null or not exists (select 1 from practice_audience(p_practice) a(id) where a.id = p_user) then
    raise exception 'That session isn''t for them.';
  end if;
  if now() >= v_row.starts_at then raise exception 'It has started: take the register instead.'; end if;
  if p_answer is not null and p_answer not in ('going', 'cant') then raise exception 'Answer Available or Can''t.'; end if;
  perform set_config('rp.coach_answer', 'on', true);
  insert into attendance_responses as r (practice_id, user_id, answer, reason, updated_at, answered_by)
  values (p_practice, p_user, p_answer,
          case when p_answer is not null then nullif(btrim(coalesce(p_reason, '')), '') end, now(),
          case when p_answer is not null and p_user <> auth.uid() then auth.uid() end)
  on conflict (practice_id, user_id) do update
    set answer = excluded.answer,
        reason = case when excluded.reason is null and excluded.answer = 'going' and r.answer = 'going' then r.reason
                      else excluded.reason end,
        updated_at = now(), answered_by = excluded.answered_by;
  perform set_config('rp.coach_answer', 'off', true);
end $$;

-- MARK: - 2. Who is coming

-- For sessions that are for the caller: how many are coming and can't, and the names of those coming. Someone blocked
-- either way is counted, not named.
create or replace function session_coming(p_practices uuid[])
returns table (practice_id uuid, going int, cant int, names text[])
language sql stable security definer set search_path = public as $$
  select pr.id,
    count(*) filter (where r.answer = 'going')::int,
    count(*) filter (where r.answer = 'cant')::int,
    coalesce(array_agg(p.display_name order by lower(p.display_name), p.id) filter (where r.answer = 'going' and not exists (
      select 1 from blocks b
      where (b.blocker_id = p.id and b.blocked_id = auth.uid()) or (b.blocker_id = auth.uid() and b.blocked_id = p.id)
    )), '{}')
  from practices pr
  cross join lateral practice_audience(pr.id) as a(id)
  join profiles p on p.id = a.id
  left join attendance_responses r on r.practice_id = pr.id and r.user_id = a.id
  where pr.id = any(coalesce(p_practices, '{}')) and not pr.cancelled and practice_is_for_me(pr.id)
  group by pr.id;
$$;

-- MARK: - 3. Another day asks again

-- Whoever moves it, the website or the iPhone, and by its boats or its erg session too: they all change this row. One that
-- has started, or has a register, keeps its answers.
create or replace function practice_day_changed()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_tz text := coalesce((select w.time_zone from coach_workouts w where w.practice_id = new.id), 'Europe/London');
begin
  if old.starts_at > now() and new.starts_at > now()
     and (old.starts_at at time zone v_tz)::date <> (new.starts_at at time zone v_tz)::date
     and not exists (select 1 from attendance_marks m where m.practice_id = new.id) then
    delete from attendance_responses where practice_id = new.id;
    delete from practice_reminders where practice_id = new.id;
    -- So the two-hour reminder goes out again for the new day.
    delete from notifications where practice_id = new.id and kind = 'practice_reminder';
  end if;
  return null;
end $$;
drop trigger if exists practice_day_changed on practices;
create trigger practice_day_changed after update of starts_at on practices
  for each row when (old.starts_at is distinct from new.starts_at) execute function practice_day_changed();

-- MARK: - 4. Copy, move and repeat

-- A copy of a session some days later at the same local time: its squads, plan, erg session, and an outing's meeting place
-- and plan. Never answers, registers, notes or boats. Internal.
create or replace function copy_practice(p_practice uuid, p_days int, p_series uuid, p_time_zone text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  pr practices;
  w coach_workouts;
  v_tz text := coalesce((select x.time_zone from coach_workouts x where x.practice_id = p_practice), p_time_zone);
  v_id uuid;
  v_workout uuid;
  v_start timestamptz;
  v_end timestamptz;
begin
  select * into pr from practices where id = p_practice;
  v_start := ((pr.starts_at at time zone v_tz) + p_days * interval '1 day') at time zone v_tz;
  v_end := ((pr.ends_at at time zone v_tz) + p_days * interval '1 day') at time zone v_tz;
  insert into practices (club_id, series_id, starts_at, ends_at, title, place, remind, created_by, kind, plan, rounds, activity)
  values (pr.club_id, p_series, v_start, v_end, pr.title, pr.place, pr.remind, auth.uid(), pr.kind, pr.plan, pr.rounds, pr.activity)
  returning id into v_id;
  insert into practice_squads (practice_id, squad_id) select v_id, squad_id from practice_squads where practice_id = pr.id;

  -- Every crew's own time, meeting place and plan; never a race's.
  insert into water_sessions (club_id, practice_id, title, starts_at, ends_at, meet_at, plan, created_by)
  select pr.club_id, v_id, x.title,
    ((x.starts_at at time zone v_tz) + p_days * interval '1 day') at time zone v_tz,
    ((x.ends_at at time zone v_tz) + p_days * interval '1 day') at time zone v_tz, x.meet_at, x.plan, auth.uid()
  from water_sessions x where x.practice_id = pr.id and x.event_id is null order by x.created_at, x.id;

  select * into w from coach_workouts x where x.practice_id = pr.id;
  if w.id is not null then
    v_workout := copy_workout(w.id, p_days);
    update coach_workouts set practice_id = v_id where id = v_workout;
  end if;
  return v_id;
end $$;

-- A copy of an erg session some days later, with who it's for. Not the session that asks about it. Internal.
create or replace function copy_workout(p_workout uuid, p_days int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  insert into coach_workouts (club_id, created_by, title, workout_date, start_time, description, zone, test_key, pieces, audience, time_zone)
  select club_id, auth.uid(), title, workout_date + p_days, start_time, description, zone, test_key, pieces, audience, time_zone
  from coach_workouts where id = p_workout
  returning id into v_id;
  insert into coach_workout_targets (workout_id, squad_id, user_id)
    select v_id, squad_id, user_id from coach_workout_targets where workout_id = p_workout;
  return v_id;
end $$;

-- Copies sessions to the week after, all or none; returns how many. p_workouts are erg sessions that don't ask rowers (one
-- that does goes with its session). Nobody is alerted, and the copies aren't a series.
create or replace function copy_sessions_to_next_week(p_practices uuid[], p_workouts uuid[], p_time_zone text)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_tz text := coalesce(nullif(p_time_zone, ''), 'Europe/London');
  v_zone text;
  v_club uuid;
  v_id uuid;
  v_count int := 0;
  pr practices;
  w coach_workouts;
begin
  select club_id into v_club from profiles where id = auth.uid();
  if v_club is null or not is_club_coach(v_club) then raise exception 'Only your club''s coaches can copy sessions.'; end if;
  if cardinality(coalesce(p_practices, '{}')) + cardinality(coalesce(p_workouts, '{}')) > 100 then
    raise exception 'Copy up to 100 sessions at a time.';
  end if;
  for v_id in select distinct x from unnest(coalesce(p_practices, '{}')) x loop
    select * into pr from practices where id = v_id and club_id = v_club;
    if pr.id is null or pr.cancelled then raise exception 'One of those sessions isn''t on any more. Open the list again.'; end if;
    v_zone := coalesce((select x.time_zone from coach_workouts x where x.practice_id = v_id), v_tz);
    if ((pr.starts_at at time zone v_zone) + interval '7 days') at time zone v_zone <= now() then
      raise exception '% can''t be copied: its new time has passed.', coalesce(pr.title, 'A session');
    end if;
    perform copy_practice(v_id, 7, null, v_tz);
    v_count := v_count + 1;
  end loop;
  for v_id in select distinct x from unnest(coalesce(p_workouts, '{}')) x loop
    select * into w from coach_workouts where id = v_id and club_id = v_club;
    if w.id is null then raise exception 'One of those sessions isn''t on any more. Open the list again.'; end if;
    if w.practice_id is not null then raise exception 'One of those sessions has changed. Open the list again.'; end if;
    if (w.workout_date + 7 + coalesce(w.start_time, time '23:59:59')) at time zone w.time_zone <= now() then
      raise exception '% can''t be copied: its new time has passed.', w.title;
    end if;
    perform copy_workout(v_id, 7);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Moves a session to another day at the same local time, or it and the later ones in its series by as many days. Its boats
-- and erg session go with it. Rowers are told once, and asked again (practice_day_changed).
create or replace function move_session(p_practice uuid, p_day date, p_rest_of_series boolean, p_time_zone text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_tz text := coalesce((select w.time_zone from coach_workouts w where w.practice_id = p_practice), nullif(p_time_zone, ''), 'Europe/London');
  v_row practices;
  v_target practices;
  v_days int;
  v_start timestamptz;
  v_moved uuid[] := '{}';
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null or v_row.cancelled then raise exception 'That session isn''t on any more.'; end if;
  if not is_club_coach(v_row.club_id) then raise exception 'Only your club''s coaches can move sessions.'; end if;
  v_days := p_day - (v_row.starts_at at time zone v_tz)::date;
  if v_days is null or v_days = 0 then raise exception 'Choose another day.'; end if;

  for v_target in
    select * from practices pr
    where pr.id = p_practice
       or (coalesce(p_rest_of_series, false) and v_row.series_id is not null
           and pr.series_id = v_row.series_id and pr.starts_at >= v_row.starts_at and not pr.cancelled)
    order by pr.starts_at for update
  loop
    if not practice_is_removable(v_target.id) then raise exception 'It has started or has a register, so it can''t move.'; end if;
    v_start := ((v_target.starts_at at time zone v_tz) + v_days * interval '1 day') at time zone v_tz;
    if v_start <= now() then raise exception 'That time has passed. Choose a later day.'; end if;
    -- Every crew's own time that day, not only those starting with the session.
    update water_sessions set
      starts_at = ((starts_at at time zone v_tz) + v_days * interval '1 day') at time zone v_tz,
      ends_at = ((ends_at at time zone v_tz) + v_days * interval '1 day') at time zone v_tz
    where practice_id = v_target.id and event_id is null;
    update practices set starts_at = v_start,
      ends_at = ((ends_at at time zone v_tz) + v_days * interval '1 day') at time zone v_tz
    where id = v_target.id;
    update coach_workouts set workout_date = workout_date + v_days where practice_id = v_target.id;
    v_moved := v_moved || v_target.id;
  end loop;
  -- As notify_practice, once each: a later one in the series can be for a squad the first isn't.
  begin
    insert into notifications (recipient_id, actor_id, kind, club_id, practice_id)
    select distinct on (a.id) a.id, auth.uid(), 'practice_changed', pr.club_id, pr.id
    from practices pr
    cross join lateral practice_audience(pr.id) as a(id)
    where pr.id = any(v_moved) and a.id <> auth.uid()
      and not exists (
        select 1 from blocks b
        where (b.blocker_id = a.id and b.blocked_id = auth.uid()) or (b.blocker_id = auth.uid() and b.blocked_id = a.id)
      )
    order by a.id, pr.starts_at;
  exception when others then
    -- An alert problem must never stop the move.
    raise warning 'practice alerts: %', sqlerrm;
  end;
end $$;

-- The same for an erg session that doesn't ask rowers. Nobody is alerted: nobody had answered.
create or replace function move_workout(p_workout uuid, p_day date)
returns void
language plpgsql security definer set search_path = public as $$
declare
  w coach_workouts;
begin
  select * into w from coach_workouts where id = p_workout for update;
  if w.id is null then raise exception 'That session isn''t on any more.'; end if;
  if not is_club_coach(w.club_id) then raise exception 'Only your club''s coaches can move sessions.'; end if;
  if w.practice_id is not null then raise exception 'That session has changed. Open it again.'; end if;
  if p_day is null or p_day = w.workout_date then raise exception 'Choose another day.'; end if;
  if (w.workout_date + coalesce(w.start_time, time '23:59:59')) at time zone w.time_zone <= now()
     or exists (select 1 from sessions s where s.workout_id = w.id) then
    raise exception 'It has started, so it can''t move.';
  end if;
  if (p_day + coalesce(w.start_time, time '23:59:59')) at time zone w.time_zone <= now() then
    raise exception 'That time has passed. Choose a later day.';
  end if;
  update coach_workouts set workout_date = p_day where id = w.id;
  -- So the reminder goes out again for the new day.
  delete from notifications where workout_id = w.id and kind = 'workout_reminder';
end $$;

-- Every week from now on: the weeks after an outing or gym session until a day, each with the same plan, as one series with
-- it. Returns how many were made. Nobody is alerted.
create or replace function repeat_session(p_practice uuid, p_until date, p_time_zone text)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_tz text := coalesce(nullif(p_time_zone, ''), 'Europe/London');
  v_row practices;
  v_series uuid := gen_random_uuid();
  v_local timestamp;
  v_count int := 0;
begin
  select * into v_row from practices where id = p_practice for update;
  if v_row.id is null or v_row.cancelled then raise exception 'That session isn''t on any more.'; end if;
  if not is_club_coach(v_row.club_id) then raise exception 'Only your club''s coaches can repeat sessions.'; end if;
  if v_row.series_id is not null then raise exception 'That session already repeats every week.'; end if;
  if v_row.activity = 'erg' or exists (select 1 from coach_workouts w where w.practice_id = v_row.id) then
    raise exception 'An erg session can''t repeat every week.';
  end if;
  v_local := v_row.starts_at at time zone v_tz;
  -- As many as a new series makes (create_practice), counting this one.
  for v_week in 1..59 loop
    exit when p_until is null or (v_local + v_week * interval '7 days')::date > p_until;
    continue when (v_local + v_week * interval '7 days') at time zone v_tz <= now();
    perform copy_practice(p_practice, v_week * 7, v_series, v_tz);
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then raise exception 'Repeat until a day at least a week after this session.'; end if;
  update practices set series_id = v_series where id = p_practice;
  return v_count;
end $$;

-- MARK: - 5. Who may call what

do $$
declare
  f text;
begin
  foreach f in array array['practice_day_changed()', 'copy_practice(uuid, int, uuid, text)', 'copy_workout(uuid, int)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'respond_practice(uuid, text, text)', 'check_in_practice(uuid)', 'respond_event(uuid, text, text)', 'coach_respond_practice(uuid, uuid, text, text)',
    'session_coming(uuid[])', 'copy_sessions_to_next_week(uuid[], uuid[], text)', 'move_session(uuid, date, boolean, text)',
    'move_workout(uuid, date)', 'repeat_session(uuid, date, text)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;

-- The API sees the new functions straight away.
notify pgrst, 'reload schema';

select 'Phase 3 is set up.' as result;
