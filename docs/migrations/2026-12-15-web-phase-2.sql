-- Web review, Phase 2 (decision 130): one page per session. Run once in the Supabase SQL editor, staging first. Safe to
-- run again. Spec: docs/superpowers/specs/2026-12-15-web-review-phase-2-design.md, Part 1.
-- Needs every earlier migration, 2026-12-14-coach-entered-bests.sql and 2026-12-14-squad-coaches-and-follow-ups.sql too.
--
-- The iPhone app is unchanged: each function it calls keeps its name and parameters.
--   1. A water session always belongs to an outing rowers are asked about (a practice), unless it is for a race.
--   2. An erg session can ask rowers if they can come, through a practice of its own.
--   3. Coaches answer for a rower, log reminders, tick Needs doing lines, write session notes and notes about rowers.
--   4. A newer test time is the rower's current one even when slower; the faster one is kept, and stays the PB.
--   5. An announcement can be for some squads.
--   6. Water sessions still to come with no practice get an outing. No alerts, no reminders.

begin;

do $$
begin
  if to_regclass('public.entered_marks') is null or to_regclass('public.follow_up_assignments') is null then
    raise exception 'Run 2026-12-14-coach-entered-bests.sql and 2026-12-14-squad-coaches-and-follow-ups.sql first, then this file.';
  end if;
end $$;

-- MARK: - Columns

alter table practices add column if not exists activity text;
alter table practices drop constraint if exists practices_activity_check;
alter table practices add constraint practices_activity_check check (activity is null or activity in ('water', 'erg'));
-- The water session that made this outing. Only that one moves, renames or removes it.
alter table practices add column if not exists made_by_water uuid references water_sessions on delete set null;
create index if not exists practices_made_by_water on practices (made_by_water) where made_by_water is not null;
-- As long as a water session's or a workout's title can be.
alter table practices drop constraint if exists practices_title_length;
alter table practices add constraint practices_title_length check (title is null or char_length(title) <= 80);

alter table coach_workouts add column if not exists practice_id uuid references practices on delete set null;
create unique index if not exists coach_workouts_practice on coach_workouts (practice_id) where practice_id is not null;
-- A workout's day and time are local; a practice's are instants.
alter table coach_workouts add column if not exists time_zone text not null default 'Europe/London';

alter table attendance_responses add column if not exists answered_by uuid references profiles on delete set null;

-- MARK: - 1. What a practice is

-- The iPhone's own titles say what a plain practice is.
create or replace function practices_set_activity()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_from_title text := case lower(btrim(coalesce(new.title, ''))) when 'water' then 'water' when 'erg' then 'erg' end;
  v_old_title text;
begin
  if new.kind <> 'practice' then
    new.activity := null;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    v_old_title := case lower(btrim(coalesce(old.title, ''))) when 'water' then 'water' when 'erg' then 'erg' end;
    -- Renamed from "Water" to something else: no longer an outing, unless boats or an erg session say so.
    if new.activity is not distinct from old.activity and old.activity = v_old_title and v_from_title is null
       and not exists (select 1 from water_sessions ws where ws.practice_id = new.id)
       and not exists (select 1 from coach_workouts w where w.practice_id = new.id) then
      new.activity := null;
    end if;
  end if;
  new.activity := coalesce(new.activity, v_from_title);
  return new;
end $$;
drop trigger if exists practices_set_activity on practices;
create trigger practices_set_activity before insert or update of title, kind, activity on practices
  for each row execute function practices_set_activity();

update practices set activity = lower(btrim(title))
where activity is null and kind = 'practice' and not cancelled and ends_at > now()
  and lower(btrim(coalesce(title, ''))) in ('water', 'erg');

-- Whether a practice can go without losing anything: not started, and no register. Internal.
create or replace function practice_is_removable(p_practice uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from practices pr where pr.id = p_practice and pr.starts_at > now())
     and not exists (select 1 from attendance_marks m where m.practice_id = p_practice);
$$;

-- Takes away a practice whose session has gone: cancelled, not deleted, if someone had answered (they're told) or a coach
-- had written a note on it. Internal.
create or replace function drop_practice(p_practice uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_answered boolean := exists (select 1 from attendance_responses r where r.practice_id = p_practice and r.answer is not null);
begin
  if not practice_is_removable(p_practice) or (select cancelled from practices where id = p_practice) then return; end if;
  if v_answered or exists (select 1 from session_notes n where n.practice_id = p_practice and btrim(n.text) <> '') then
    update practices set cancelled = true where id = p_practice;
    if v_answered then perform notify_practice(p_practice, 'practice_cancelled'); end if;
  else
    delete from practices where id = p_practice;
  end if;
end $$;

-- A practice's time changed: the water sessions that started with it, and its erg session, go with it. Internal.
create or replace function move_practice_contents(p_practice uuid, p_old_start timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_new practices;
begin
  select * into v_new from practices where id = p_practice;
  update water_sessions ws set starts_at = v_new.starts_at, ends_at = v_new.ends_at
  where ws.practice_id = p_practice and ws.event_id is null and ws.starts_at = p_old_start
    and (ws.starts_at, ws.ends_at) is distinct from (v_new.starts_at, v_new.ends_at);
  update coach_workouts w set workout_date = (v_new.starts_at at time zone w.time_zone)::date,
                              start_time = (v_new.starts_at at time zone w.time_zone)::time
  where w.practice_id = p_practice;
end $$;

-- MARK: - 2. Practices: the iPhone's functions, now carrying what is inside

-- As in 2026-10-16-calendar.sql, with the boats and the erg session moving too.
create or replace function update_practice(
  p_practice uuid, p_rest_of_series boolean, p_title text, p_place text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_squads uuid[], p_remind boolean, p_time_zone text
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row practices;
  v_tz text := coalesce(nullif(p_time_zone, ''), 'Europe/London');
  v_start_time time := (p_starts_at at time zone v_tz)::time;
  v_end_time time := (p_ends_at at time zone v_tz)::time;
  v_target uuid;
  v_old_start timestamptz;
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null then raise exception 'That practice no longer exists.'; end if;
  if not is_club_coach(v_row.club_id) then raise exception 'Only your club''s coaches can change practices.'; end if;
  if p_ends_at <= p_starts_at then raise exception 'A practice has to end after it starts.'; end if;

  for v_target, v_old_start in
    select pr.id, pr.starts_at from practices pr
    where pr.id = p_practice
       or (coalesce(p_rest_of_series, false) and v_row.series_id is not null
           and pr.series_id = v_row.series_id and pr.starts_at >= v_row.starts_at and not pr.cancelled)
  loop
    update practices pr set
      title = nullif(btrim(coalesce(p_title, '')), ''),
      place = nullif(btrim(coalesce(p_place, '')), ''),
      remind = coalesce(p_remind, true),
      starts_at = case when pr.id = p_practice and not coalesce(p_rest_of_series, false) then p_starts_at
                       else ((pr.starts_at at time zone v_tz)::date + v_start_time) at time zone v_tz end,
      ends_at = case when pr.id = p_practice and not coalesce(p_rest_of_series, false) then p_ends_at
                     else ((pr.starts_at at time zone v_tz)::date + v_end_time) at time zone v_tz end
    where pr.id = v_target;
    delete from practice_squads where practice_id = v_target;
    insert into practice_squads (practice_id, squad_id)
      select v_target, s.id from squads s where s.id = any(coalesce(p_squads, '{}')) and s.club_id = v_row.club_id;
    perform move_practice_contents(v_target, v_old_start);
    -- Its erg session keeps the same name and squads, so a later change there doesn't undo this one.
    update coach_workouts w set
      title = coalesce((select pr.title from practices pr where pr.id = v_target), w.title),
      audience = case when exists (select 1 from practice_squads where practice_id = v_target) then 'squads' else 'club' end
    where w.practice_id = v_target;
    delete from coach_workout_targets t using coach_workouts w where w.id = t.workout_id and w.practice_id = v_target;
    insert into coach_workout_targets (workout_id, squad_id)
      select w.id, ps.squad_id from coach_workouts w join practice_squads ps on ps.practice_id = w.practice_id
      where w.practice_id = v_target;
  end loop;
  perform notify_practice(p_practice, 'practice_changed');
end $$;

-- As in 2026-10-16-calendar.sql. Its boats go too, so nothing cancelled looks live. An erg session inside stays, with
-- its scores and notes, but no longer asks.
create or replace function cancel_practice(p_practice uuid, p_rest_of_series boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row practices;
  v_ids uuid[];
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null then return; end if;
  if not is_club_coach(v_row.club_id) then raise exception 'Only your club''s coaches can cancel practices.'; end if;
  select array_agg(id) into v_ids from practices
  where id = p_practice
     or (coalesce(p_rest_of_series, false) and v_row.series_id is not null
         and series_id = v_row.series_id and starts_at >= v_row.starts_at);
  update practices set cancelled = true where id = any(v_ids);
  delete from water_sessions where practice_id = any(v_ids) and event_id is null;
  update coach_workouts set practice_id = null where practice_id = any(v_ids);
  perform notify_practice(p_practice, 'practice_cancelled');
end $$;

-- MARK: - 3. Water sessions

-- The outing a water session with no race belongs to: an open practice at that time that isn't erg or gym, or else a
-- new outing. None for a session that has ended. Internal.
create or replace function outing_for_water(p_session uuid, p_alert boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  ws water_sessions;
  v_id uuid;
begin
  select * into ws from water_sessions where id = p_session;
  select pr.id into v_id from practices pr
  where pr.club_id = ws.club_id and not pr.cancelled and pr.kind = 'practice' and pr.activity is distinct from 'erg'
    and ws.starts_at >= pr.starts_at - interval '30 minutes' and ws.starts_at < pr.ends_at
  order by abs(extract(epoch from pr.starts_at - ws.starts_at)), pr.created_at limit 1;
  if v_id is null and ws.ends_at > now() then
    insert into practices (club_id, starts_at, ends_at, title, place, remind, created_by, activity, made_by_water)
    values (ws.club_id, ws.starts_at, ws.ends_at, ws.title, ws.meet_at, p_alert, ws.created_by, 'water', ws.id)
    returning id into v_id;
    if p_alert then perform notify_practice(v_id, 'new_practice'); end if;
  end if;
  return v_id;
end $$;

-- The water session that made this outing has left it: the next one there leads it now. False if there's none. Internal.
create or replace function hand_over_outing(p_practice uuid, p_from uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_next uuid;
begin
  select id into v_next from water_sessions where practice_id = p_practice and event_id is null and id <> p_from
  order by created_at, id limit 1;
  if v_next is null then return false; end if;
  update practices set made_by_water = v_next where id = p_practice;
  return true;
end $$;

-- As in 2026-10-18-water-session-ends.sql, always with an outing.
create or replace function save_water_session(
  p_session uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz, p_meet_at text, p_plan text,
  p_practice uuid, p_event uuid
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_id uuid := p_session;
  v_ends timestamptz := coalesce(p_ends_at, p_starts_at + interval '2 hours');
  v_title text := btrim(p_title);
  v_meet text := nullif(btrim(coalesce(p_meet_at, '')), '');
  v_plan text := nullif(btrim(coalesce(p_plan, '')), '');
  v_old water_sessions;
  v_linked practices;
  v_new uuid;
  v_shared boolean;
begin
  select club_id into v_club from profiles where id = auth.uid();
  if v_club is null or not is_club_coach(v_club) then raise exception 'Only your club''s coaches can set water sessions.'; end if;
  if v_ends <= p_starts_at then raise exception 'A session has to end after it starts.'; end if;
  if p_practice is not null and not exists (select 1 from practices where id = p_practice and club_id = v_club) then
    raise exception 'That session no longer exists.';
  end if;

  if v_id is null then
    insert into water_sessions (club_id, practice_id, event_id, title, starts_at, ends_at, meet_at, plan, created_by)
    values (v_club, p_practice, p_event, v_title, p_starts_at, v_ends, v_meet, v_plan, auth.uid())
    returning id into v_id;
    if p_practice is null and p_event is null then
      v_new := outing_for_water(v_id, true);
      update water_sessions set practice_id = v_new where id = v_id;
    end if;
    return v_id;
  end if;

  select * into v_old from water_sessions where id = v_id and club_id = v_club for update;
  if v_old.id is null then raise exception 'That water session no longer exists.'; end if;
  select * into v_linked from practices where id = v_old.practice_id;
  update water_sessions set title = v_title, starts_at = p_starts_at, ends_at = v_ends, meet_at = v_meet, plan = v_plan
  where id = v_id;

  -- A race keeps its race, and a cancelled session stays cancelled.
  if v_old.event_id is not null or v_linked.cancelled then return v_id; end if;

  v_shared := exists (select 1 from water_sessions ws where ws.practice_id = v_linked.id and ws.id <> v_id);
  if v_linked.made_by_water = v_id and (p_practice is null or p_practice = v_linked.id)
     and (not v_shared or p_starts_at = v_old.starts_at) then
    -- Its own outing goes with it. Its squads stay as the coach set them.
    update practices set title = v_title, starts_at = p_starts_at, ends_at = v_ends, place = coalesce(v_meet, place)
    where id = v_linked.id;
    if (v_linked.starts_at, v_linked.ends_at) is distinct from (p_starts_at, v_ends) then
      if v_ends > now() then perform notify_practice(v_linked.id, 'practice_changed'); end if;
    end if;
    return v_id;
  end if;

  v_new := coalesce(p_practice, case
    -- Still within the practice it was planned for.
    when v_linked.id is not null and p_starts_at >= v_linked.starts_at - interval '30 minutes' and p_starts_at < v_linked.ends_at
      then v_linked.id end);
  if v_new is null then v_new := outing_for_water(v_id, true); end if;
  update water_sessions set practice_id = v_new where id = v_id;
  if v_linked.made_by_water = v_id then
    if v_shared then
      -- Another water session is still there at the old time: the outing is now that one's.
      perform hand_over_outing(v_linked.id, v_id);
    elsif v_new is distinct from v_linked.id then
      perform drop_practice(v_linked.id);
    end if;
  end if;
  return v_id;
end $$;

-- An older app, which sends no end.
create or replace function save_water_session(
  p_session uuid, p_title text, p_starts_at timestamptz, p_meet_at text, p_plan text, p_practice uuid, p_event uuid
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_ends timestamptz;
begin
  -- Moving it keeps its length.
  select p_starts_at + (ws.ends_at - ws.starts_at) into v_ends from water_sessions ws where ws.id = p_session;
  return save_water_session(p_session, p_title, p_starts_at, v_ends, p_meet_at, p_plan, p_practice, p_event);
end $$;

create or replace function delete_water_session(p_session uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  ws water_sessions;
  v_made boolean;
begin
  select * into ws from water_sessions where id = p_session;
  if ws.id is null or not is_club_coach(ws.club_id) then return; end if;
  v_made := exists (select 1 from practices where id = ws.practice_id and made_by_water = ws.id);
  delete from water_sessions where id = ws.id;
  if v_made and not hand_over_outing(ws.practice_id, ws.id) then perform drop_practice(ws.practice_id); end if;
end $$;

-- The web's outing: the practice and its water session, together. Weekly when p_repeat_until is set (new ones only).
create or replace function save_outing(
  p_practice uuid, p_rest_of_series boolean, p_title text, p_place text, p_meet_at text, p_plan text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_squads uuid[], p_repeat_until date, p_remind boolean, p_time_zone text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_title text := coalesce(nullif(btrim(coalesce(p_title, '')), ''), 'Outing');
  v_meet text := nullif(btrim(coalesce(p_meet_at, '')), '');
  v_plan text := nullif(btrim(coalesce(p_plan, '')), '');
  v_id uuid := p_practice;
  v_row practices;
  v_target practices;
  v_water uuid;
begin
  if v_id is null then
    v_id := create_practice(v_title, p_place, p_starts_at, p_ends_at, p_squads, p_repeat_until, p_remind, p_time_zone);
  else
    if exists (select 1 from practices where id = v_id and cancelled) then raise exception 'That outing was cancelled.'; end if;
    if exists (select 1 from practices where id = v_id and (kind <> 'practice' or activity = 'erg')) then
      raise exception 'That session isn''t an outing.';
    end if;
    perform update_practice(v_id, p_rest_of_series, v_title, p_place, p_starts_at, p_ends_at, p_squads, p_remind, p_time_zone);
  end if;
  select * into v_row from practices where id = v_id;
  for v_target in
    select * from practices pr
    where pr.id = v_id
       or ((p_practice is null or coalesce(p_rest_of_series, false)) and v_row.series_id is not null
           and pr.series_id = v_row.series_id and pr.starts_at >= v_row.starts_at and not pr.cancelled)
  loop
    update practices set activity = 'water' where id = v_target.id;
    select ws.id into v_water from water_sessions ws where ws.practice_id = v_target.id and ws.event_id is null
    order by (ws.starts_at = v_target.starts_at) desc, ws.created_at limit 1;
    if v_water is null then
      insert into water_sessions (club_id, practice_id, title, starts_at, ends_at, meet_at, plan, created_by)
      values (v_target.club_id, v_target.id, v_title, v_target.starts_at, v_target.ends_at, v_meet, v_plan, auth.uid());
    else
      update water_sessions set title = v_title, meet_at = v_meet, plan = v_plan where id = v_water;
    end if;
  end loop;
  return v_id;
end $$;

-- MARK: - 4. Erg sessions that ask

-- Keeps an erg session's practice in line with it. Internal.
create or replace function sync_erg_practice(p_workout uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  w coach_workouts;
  pr practices;
  v_start timestamptz;
begin
  select * into w from coach_workouts where id = p_workout;
  if w.practice_id is null then return; end if;
  select * into pr from practices where id = w.practice_id;
  -- With no time, or for named rowers, there's nothing to ask a squad about.
  if w.start_time is null or w.audience = 'rowers' then
    update coach_workouts set practice_id = null where id = w.id;
    if practice_is_removable(pr.id) then delete from practices where id = pr.id; end if;
    return;
  end if;
  v_start := (w.workout_date + w.start_time) at time zone w.time_zone;
  update practices set title = w.title, starts_at = v_start, ends_at = v_start + (pr.ends_at - pr.starts_at), activity = 'erg'
  where id = pr.id;
  delete from practice_squads where practice_id = pr.id;
  insert into practice_squads (practice_id, squad_id)
    select pr.id, t.squad_id from coach_workout_targets t where t.workout_id = w.id and t.squad_id is not null;
  if v_start is distinct from pr.starts_at and v_start > now() then perform notify_practice(pr.id, 'practice_changed'); end if;
end $$;

-- As in 2026-11-05-edit-workout.sql, with its practice following.
create or replace function update_workout(
  p_workout uuid, p_title text, p_date date, p_start_time time, p_description text, p_zone text,
  p_test_key text, p_pieces jsonb, p_audience text, p_squads uuid[], p_rowers uuid[]
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
begin
  select club_id into v_club from coach_workouts where id = p_workout;
  if v_club is null then raise exception 'That workout isn''t there any more.'; end if;
  if not is_club_coach(v_club) then raise exception 'Only your club''s coaches can change workouts.'; end if;
  if coalesce(char_length(btrim(p_title)), 0) = 0 then raise exception 'Give the workout a title.'; end if;
  if p_audience not in ('club', 'squads', 'rowers') then raise exception 'Choose who the workout is for.'; end if;
  if jsonb_typeof(coalesce(p_pieces, '[]'::jsonb)) <> 'array' then raise exception 'Pieces must be a list.'; end if;
  if p_test_key is not null
     and p_test_key not in ('500m', '1k', '2k', '5k', '6k', '10k', '4min', '30min', '60min')
     and not exists (select 1 from club_tests ct where ct.club_id = v_club and 'club:' || ct.id::text = p_test_key) then
    raise exception 'That test isn''t one of your club''s tests.';
  end if;

  update coach_workouts
     set title = btrim(p_title), workout_date = p_date, start_time = p_start_time,
         description = nullif(btrim(coalesce(p_description, '')), ''), zone = p_zone,
         test_key = p_test_key, pieces = coalesce(p_pieces, '[]'::jsonb), audience = p_audience
   where id = p_workout;

  delete from coach_workout_targets where workout_id = p_workout;
  if p_audience = 'squads' then
    insert into coach_workout_targets (workout_id, squad_id)
      select p_workout, s.id from squads s where s.id = any(coalesce(p_squads, '{}')) and s.club_id = v_club;
    if not found then raise exception 'Choose at least one squad.'; end if;
  elsif p_audience = 'rowers' then
    insert into coach_workout_targets (workout_id, user_id)
      select p_workout, p.id from profiles p
      where p.id = any(coalesce(p_rowers, '{}')) and p.club_id = v_club and p.is_rower;
    if not found then raise exception 'Choose at least one rower.'; end if;
  end if;
  perform sync_erg_practice(p_workout);
end $$;

-- As in 2026-10-05-coaching.sql. Its practice goes too, unless it holds a register.
create or replace function delete_workout(p_workout uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  w coach_workouts;
begin
  select * into w from coach_workouts where id = p_workout;
  if w.id is null then return; end if;
  if not is_club_coach(w.club_id) then raise exception 'Only your club''s coaches can delete workouts.'; end if;
  delete from coach_workouts where id = p_workout;
  if w.practice_id is not null then perform drop_practice(w.practice_id); end if;
end $$;

-- The web's erg session, with "Ask rowers if they can come". A new one sends only the erg session's own alert.
create or replace function save_erg_session(
  p_workout uuid, p_title text, p_date date, p_start_time time, p_description text, p_zone text,
  p_test_key text, p_pieces jsonb, p_audience text, p_squads uuid[], p_rowers uuid[],
  p_ask boolean, p_minutes int, p_place text, p_remind boolean, p_time_zone text
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_workout;
  v_tz text := coalesce(nullif(p_time_zone, ''), 'Europe/London');
  v_minutes int := coalesce(p_minutes, 90);
  w coach_workouts;
  v_start timestamptz;
  v_practice uuid;
begin
  if v_id is not null and not exists (select 1 from coach_workouts where id = v_id and is_club_coach(club_id)) then
    raise exception 'Only your club''s coaches can change workouts.';
  end if;
  if coalesce(p_ask, false) then
    if p_start_time is null then raise exception 'Give it a start time to ask rowers if they can come.'; end if;
    if p_audience = 'rowers' then raise exception 'Only a session for the club or its squads can ask rowers.'; end if;
    if v_minutes < 10 or v_minutes > 600 then raise exception 'A session lasts from 10 minutes to 10 hours.'; end if;
  elsif v_id is not null then
    select practice_id into v_practice from coach_workouts where id = v_id;
    if v_practice is not null then
      if not practice_is_removable(v_practice) then
        raise exception 'It has started or has a register, so rowers stay asked.';
      end if;
      -- The session is still on, so nobody is told it was cancelled.
      delete from practices where id = v_practice;
    end if;
  end if;

  if v_id is null then
    v_id := create_workout(p_title, p_date, p_start_time, p_description, p_zone, p_test_key, p_pieces, p_audience, p_squads, p_rowers);
    update coach_workouts set time_zone = v_tz where id = v_id;
  else
    update coach_workouts set time_zone = v_tz where id = v_id;
    perform update_workout(v_id, p_title, p_date, p_start_time, p_description, p_zone, p_test_key, p_pieces, p_audience, p_squads, p_rowers);
  end if;
  if not coalesce(p_ask, false) then return v_id; end if;

  select * into w from coach_workouts where id = v_id;
  v_start := (w.workout_date + w.start_time) at time zone v_tz;
  if w.practice_id is null then
    insert into practices (club_id, starts_at, ends_at, title, place, remind, created_by, activity)
    values (w.club_id, v_start, v_start + v_minutes * interval '1 minute', w.title,
            nullif(btrim(coalesce(p_place, '')), ''), coalesce(p_remind, true), auth.uid(), 'erg')
    returning id into v_practice;
    insert into practice_squads (practice_id, squad_id)
      select v_practice, t.squad_id from coach_workout_targets t where t.workout_id = w.id and t.squad_id is not null;
    update coach_workouts set practice_id = v_practice where id = w.id;
    -- Switched on later: rowers knew of the session, not that it asks.
    if p_workout is not null and v_start > now() then perform notify_practice(v_practice, 'new_practice'); end if;
  else
    update practices set ends_at = starts_at + v_minutes * interval '1 minute',
                         place = nullif(btrim(coalesce(p_place, '')), ''), remind = coalesce(p_remind, true)
    where id = w.practice_id;
  end if;
  return v_id;
end $$;

-- MARK: - 5. A coach answers for a rower

-- Only coach_respond_practice says who answered; the rower's own answer clears it.
create or replace function attendance_responses_answered_by()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rp.coach_answer', true), '') = 'on' then return new; end if;
  if tg_op = 'INSERT' then
    new.answered_by := null;
  elsif new.answer is distinct from old.answer or new.updated_at is distinct from old.updated_at then
    new.answered_by := null;
  end if;
  return new;
end $$;
drop trigger if exists attendance_responses_answered_by on attendance_responses;
create trigger attendance_responses_answered_by before insert or update on attendance_responses
  for each row execute function attendance_responses_answered_by();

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
  insert into attendance_responses (practice_id, user_id, answer, reason, updated_at, answered_by)
  values (p_practice, p_user, p_answer,
          case when p_answer = 'cant' then nullif(btrim(coalesce(p_reason, '')), '') end, now(),
          case when p_answer is not null and p_user <> auth.uid() then auth.uid() end)
  on conflict (practice_id, user_id) do update
    set answer = excluded.answer, reason = excluded.reason, updated_at = now(), answered_by = excluded.answered_by;
  perform set_config('rp.coach_answer', 'off', true);
end $$;

-- MARK: - 6. Reminders, Needs doing, notes

create table if not exists practice_reminders (
  practice_id uuid not null references practices on delete cascade,
  user_id     uuid not null references profiles on delete cascade,
  reminded_by uuid references profiles on delete set null,
  reminded_at timestamptz not null default now(),
  primary key (practice_id, user_id)
);
alter table practice_reminders enable row level security;
drop policy if exists read_coaches on practice_reminders;
create policy read_coaches on practice_reminders for select to authenticated
  using (exists (select 1 from practices pr where pr.id = practice_id and is_club_coach(pr.club_id)));

-- A coach opened the reminder for these rowers (the message itself goes by WhatsApp). The latest time is kept.
create or replace function log_reminder(p_practice uuid, p_users uuid[])
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from practices pr where pr.id = p_practice and is_club_coach(pr.club_id)) then
    raise exception 'Only your club''s coaches can remind rowers.';
  end if;
  insert into practice_reminders (practice_id, user_id, reminded_by, reminded_at)
  select p_practice, a.id, auth.uid(), now() from practice_audience(p_practice) a(id) where a.id = any(coalesce(p_users, '{}'))
  on conflict (practice_id, user_id) do update set reminded_by = excluded.reminded_by, reminded_at = excluded.reminded_at;
end $$;

-- A Needs doing line a coach has ticked. It stays hidden, for every coach, while its facts are the same.
create table if not exists follow_up_done (
  club_id  uuid not null references clubs on delete cascade,
  item_key text not null check (char_length(item_key) between 1 and 200),
  facts    text not null default '' check (char_length(facts) <= 500),
  done_by  uuid references profiles on delete set null,
  done_at  timestamptz not null default now(),
  primary key (club_id, item_key)
);
alter table follow_up_done enable row level security;
drop policy if exists read_coaches_and_managers on follow_up_done;
create policy read_coaches_and_managers on follow_up_done for select to authenticated
  using (is_club_coach(club_id) or is_club_manager(club_id, 'co_owner'));

create or replace function set_follow_up_done(p_club uuid, p_item_key text, p_facts text, p_done boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_club is null or not (is_club_coach(p_club) or is_club_manager(p_club, 'co_owner')) then
    raise exception 'Only your club''s coaches can tick this off.';
  end if;
  if coalesce(p_done, true) then
    insert into follow_up_done (club_id, item_key, facts, done_by, done_at)
    values (p_club, p_item_key, coalesce(p_facts, ''), auth.uid(), now())
    on conflict (club_id, item_key) do update set facts = excluded.facts, done_by = excluded.done_by, done_at = excluded.done_at;
  else
    delete from follow_up_done where club_id = p_club and item_key = p_item_key;
  end if;
end $$;

-- The coaches' shared note on a session. (An erg session's is its notepad's.)
create table if not exists session_notes (
  practice_id uuid primary key references practices on delete cascade,
  text        text not null default '' check (char_length(text) <= 10000),
  updated_by  uuid references profiles on delete set null,
  updated_at  timestamptz not null default now()
);
alter table session_notes enable row level security;
drop policy if exists read_coaches on session_notes;
create policy read_coaches on session_notes for select to authenticated
  using (exists (select 1 from practices pr where pr.id = practice_id and is_club_coach(pr.club_id)));

-- Saves the note if nobody has since the version the coach started from (p_base, null for none). Otherwise nothing is
-- written and the newer text comes back, for the coach to merge.
create or replace function save_session_note(p_practice uuid, p_text text, p_base timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_now timestamptz := clock_timestamp();
  n session_notes;
begin
  if not exists (select 1 from practices pr where pr.id = p_practice and is_club_coach(pr.club_id)) then
    raise exception 'Only your club''s coaches can write notes.';
  end if;
  if char_length(coalesce(p_text, '')) > 10000 then raise exception 'A note holds up to 10,000 characters.'; end if;
  if p_base is null then
    insert into session_notes (practice_id, text, updated_by, updated_at) values (p_practice, coalesce(p_text, ''), auth.uid(), v_now)
    on conflict (practice_id) do nothing returning * into n;
  else
    update session_notes set text = coalesce(p_text, ''), updated_by = auth.uid(),
      -- Always later than the version it replaces, even within one tick of the clock.
      updated_at = greatest(v_now, p_base + interval '1 microsecond')
    where practice_id = p_practice and updated_at = p_base returning * into n;
  end if;
  if n.practice_id is not null then return jsonb_build_object('saved', true, 'text', n.text, 'updated_at', n.updated_at); end if;
  select * into n from session_notes where practice_id = p_practice;
  return jsonb_build_object('saved', false, 'text', coalesce(n.text, ''), 'updated_at', n.updated_at, 'updated_by', n.updated_by);
end $$;

-- What coaches write about one rower. Every coach in the club reads it; the rower never does, not even one who coaches.
create table if not exists rower_notes (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs on delete cascade,
  rower_id    uuid not null references profiles on delete cascade,
  author_id   uuid references profiles on delete set null,
  practice_id uuid references practices on delete set null,
  workout_id  uuid references coach_workouts on delete set null,
  text        text not null check (char_length(btrim(text)) between 1 and 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists rower_notes_rower on rower_notes (rower_id, created_at desc);
create index if not exists rower_notes_club on rower_notes (club_id, created_at desc);
alter table rower_notes enable row level security;
drop policy if exists read_coaches_not_the_rower on rower_notes;
create policy read_coaches_not_the_rower on rower_notes for select to authenticated
  using (is_club_coach(club_id) and rower_id <> auth.uid());

create or replace function add_rower_note(p_rower uuid, p_text text, p_practice uuid, p_workout uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_id uuid;
begin
  select club_id into v_club from profiles where id = auth.uid();
  if p_rower = auth.uid() then raise exception 'You can''t write a note about yourself.'; end if;
  if not coaches_rower(p_rower) then raise exception 'You can only write notes about rowers you coach.'; end if;
  if char_length(btrim(coalesce(p_text, ''))) not between 1 and 2000 then raise exception 'A note is 1 to 2,000 characters.'; end if;
  insert into rower_notes (club_id, rower_id, author_id, practice_id, workout_id, text)
  values (v_club, p_rower, auth.uid(),
          (select id from practices where id = p_practice and club_id = v_club),
          (select id from coach_workouts where id = p_workout and club_id = v_club), btrim(p_text))
  returning id into v_id;
  return v_id;
end $$;

-- Whether the caller may change a note: its author while they coach there, the owner or a co-owner; never its rower. Internal.
create or replace function can_change_rower_note(p_note uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from rower_notes n where n.id = p_note and n.rower_id <> auth.uid()
      and ((n.author_id = auth.uid() and is_club_coach(n.club_id)) or is_club_manager(n.club_id, 'co_owner')));
$$;

create or replace function update_rower_note(p_note uuid, p_text text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_change_rower_note(p_note) then raise exception 'Only the coach who wrote it, or the club''s owner, can change this note.'; end if;
  if char_length(btrim(coalesce(p_text, ''))) not between 1 and 2000 then raise exception 'A note is 1 to 2,000 characters.'; end if;
  update rower_notes set text = btrim(p_text), updated_at = now() where id = p_note;
end $$;

create or replace function delete_rower_note(p_note uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_change_rower_note(p_note) then raise exception 'Only the coach who wrote it, or the club''s owner, can delete this note.'; end if;
  delete from rower_notes where id = p_note;
end $$;

-- MARK: - 7. Test times: the newest is the current one, the fastest stays the PB

create table if not exists entered_test_history (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles on delete cascade,
  distance_key text not null,
  distance_m   int not null,
  time_ms      bigint not null,
  set_on       date not null,
  -- The coach who typed it; null for the rower's own.
  entered_by   uuid references profiles on delete set null,
  -- Whether a coach typed it, kept when that coach's account goes.
  by_coach     boolean not null default false,
  workout_id   uuid references coach_workouts on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists entered_test_history_user on entered_test_history (user_id, distance_key, set_on);
alter table entered_test_history enable row level security;
drop policy if exists read_own_or_coach on entered_test_history;
create policy read_own_or_coach on entered_test_history for select to authenticated
  using (user_id = auth.uid() or coaches_rower(user_id));

-- Makes the latest time in the history the rower's entered one. Internal.
create or replace function set_current_entered_test(p_user uuid, p_key text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  h entered_test_history;
  v_id uuid;
begin
  select * into h from entered_test_history where user_id = p_user and distance_key = p_key
  order by set_on desc, created_at desc, id limit 1;
  if h.id is null then return; end if;
  perform set_config('rp.coach_entry', 'on', true);
  select id into v_id from declared_bests where user_id = p_user and entered_test_key(distance_m, time_ms) = p_key
  order by created_at, id limit 1;
  if v_id is null then
    insert into declared_bests (user_id, distance_m, time_ms, set_on, entered_by)
    values (p_user, h.distance_m, h.time_ms, h.set_on, h.entered_by);
  else
    update declared_bests set distance_m = h.distance_m, time_ms = h.time_ms, set_on = h.set_on, entered_by = h.entered_by
    where id = v_id;
    delete from declared_bests where user_id = p_user and id <> v_id and entered_test_key(distance_m, time_ms) = p_key;
  end if;
  perform set_config('rp.coach_entry', 'off', true);
end $$;

-- Records one test time a coach typed. Returns { user_id, is_pb, is_current }. Internal: callers check the coach.
create or replace function record_entered_test(p_user uuid, p_key text, p_distance_m int, p_time_ms bigint, p_on date, p_workout uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_timed boolean := p_key in ('4min', '30min', '60min');
  v_current boolean;
  v_pb boolean;
begin
  perform pg_advisory_xact_lock(hashtext('entered_test:' || p_user::text));
  -- What it replaces is kept (every one, if the rower typed several).
  insert into entered_test_history (user_id, distance_key, distance_m, time_ms, set_on, entered_by, by_coach, created_at)
  select p_user, p_key, b.distance_m, b.time_ms, b.set_on, b.entered_by, b.entered_by is not null, b.created_at
  from declared_bests b
  where b.user_id = p_user and entered_test_key(b.distance_m, b.time_ms) = p_key
    and not exists (
      select 1 from entered_test_history h where h.user_id = p_user and h.distance_key = p_key
        and h.distance_m = b.distance_m and h.time_ms = b.time_ms and h.set_on = b.set_on);
  -- Typed again by a coach for the same session, or the same day without one: this corrects it.
  delete from entered_test_history h
  where h.user_id = p_user and h.distance_key = p_key and h.by_coach
    and case when p_workout is not null then h.workout_id = p_workout else h.workout_id is null and h.set_on = p_on end;

  select not exists (
    select 1 from (
      select h.distance_m, h.time_ms::bigint as time_ms from entered_test_history h where h.user_id = p_user and h.distance_key = p_key
      union all
      select r.distance_m, r.time_ms::bigint from test_results r where r.user_id = p_user and r.distance_key = p_key
    ) x where case when v_timed then x.distance_m >= p_distance_m else x.time_ms <= p_time_ms end) into v_pb;
  insert into entered_test_history (user_id, distance_key, distance_m, time_ms, set_on, entered_by, by_coach, workout_id, created_at)
  values (p_user, p_key, p_distance_m, p_time_ms, p_on, auth.uid(), true, p_workout,
          -- Always the latest typed, even within one tick of the clock, so it's the current one of its day.
          greatest(clock_timestamp(), (select max(h.created_at) + interval '1 microsecond' from entered_test_history h
                                       where h.user_id = p_user and h.distance_key = p_key)));

  perform set_current_entered_test(p_user, p_key);
  select exists (select 1 from declared_bests d where d.user_id = p_user and d.distance_m = p_distance_m
                 and d.time_ms = p_time_ms and d.set_on = p_on) into v_current;
  return jsonb_build_object('user_id', p_user, 'is_pb', v_pb, 'is_current', v_current);
end $$;

-- As in 2026-12-14-coach-entered-bests.sql, keeping the time it replaces.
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

  v_key := entered_test_key(p_distance_m, p_duration_ms::bigint);
  if v_key is not null then
    perform record_entered_test(p_user, v_key, p_distance_m, p_duration_ms::bigint, p_on, null);
    return;
  end if;

  -- Not a standard test: only the same distance and time is the same score.
  perform set_config('rp.coach_entry', 'on', true);
  select id into v_id from declared_bests
   where user_id = p_user and distance_m = p_distance_m and time_ms = p_duration_ms order by created_at, id limit 1;
  if v_id is null then
    insert into declared_bests (user_id, distance_m, time_ms, set_on, entered_by)
    values (p_user, p_distance_m, p_duration_ms, p_on, auth.uid());
  else
    update declared_bests set set_on = p_on, entered_by = auth.uid() where id = v_id;
    delete from declared_bests where user_id = p_user and id <> v_id and distance_m = p_distance_m and time_ms = p_duration_ms;
  end if;
  perform set_config('rp.coach_entry', 'off', true);
end $$;

-- As in 2026-12-14. The score leaves the history too, so a typing mistake never stays as a PB, and the one before it
-- becomes the current one again.
create or replace function coach_delete_declared_best(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  b declared_bests;
  v_key text;
begin
  select * into b from declared_bests where id = p_id;
  if b.id is null then raise exception 'That score no longer exists.'; end if;
  if auth.uid() is null or not coaches_rower(b.user_id) then
    raise exception 'You can only delete scores for rowers you coach.';
  end if;
  v_key := entered_test_key(b.distance_m, b.time_ms);
  perform set_config('rp.coach_entry', 'on', true);
  delete from declared_bests where id = p_id;
  delete from entered_marks where declared_best_id = p_id;
  perform set_config('rp.coach_entry', 'off', true);
  if v_key is not null then
    delete from entered_test_history where user_id = b.user_id and distance_key = v_key
      and distance_m = b.distance_m and time_ms = b.time_ms and set_on = b.set_on;
    perform set_current_entered_test(b.user_id, v_key);
  end if;
end $$;

-- Save test times: p_rows is [{ "user_id", "distance_m", "time_ms" }], for a standard test-day session. All or none.
create or replace function record_test_times(p_workout uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  w coach_workouts;
  v_row jsonb;
  v_user uuid;
  v_distance int;
  v_time bigint;
  v_out jsonb := '[]'::jsonb;
begin
  select * into w from coach_workouts where id = p_workout;
  if w.id is null then raise exception 'That session no longer exists.'; end if;
  if not is_club_coach(w.club_id) then raise exception 'Only your club''s coaches can save test times.'; end if;
  if w.test_key is null or w.test_key like 'club:%' then raise exception 'That session isn''t a standard test.'; end if;
  if w.workout_date > current_date + 1 then raise exception 'That test hasn''t happened yet.'; end if;
  for v_row in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    v_user := (v_row ->> 'user_id')::uuid;
    v_distance := (v_row ->> 'distance_m')::int;
    v_time := (v_row ->> 'time_ms')::bigint;
    if not coaches_rower(v_user) then raise exception 'You can only add scores for rowers you coach.'; end if;
    if v_distance is null or v_distance not between 100 and 100000 or v_time is null or v_time not between 10000 and 36000000 then
      raise exception 'One of the times is out of range.';
    end if;
    if entered_test_key(v_distance, v_time) is distinct from w.test_key then
      raise exception 'One of the times isn''t for this test.';
    end if;
    v_out := v_out || jsonb_build_array(record_entered_test(v_user, w.test_key, v_distance, v_time, w.workout_date, w.id));
  end loop;
  return v_out;
end $$;

-- MARK: - 8. Announcements to some squads

alter table announcements add column if not exists audience text not null default 'club';
alter table announcements drop constraint if exists announcements_audience_check;
alter table announcements add constraint announcements_audience_check check (audience in ('club', 'squads'));
create table if not exists announcement_squads (
  announcement_id uuid not null references announcements on delete cascade,
  squad_id        uuid not null references squads on delete cascade,
  primary key (announcement_id, squad_id)
);
create index if not exists announcement_squads_squad on announcement_squads (squad_id);

-- Whether the caller sees an announcement: everyone in the club, or for squads their members and whoever looks after
-- announcements. One whose squads have all gone is seen only by the latter.
create or replace function can_see_announcement(p_announcement uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from announcements a
    where a.id = p_announcement
      and a.club_id = (select p.club_id from profiles p where p.id = auth.uid())
      and (a.audience = 'club' or is_club_coach(a.club_id) or can_manage_announcements(a.club_id) or exists (
        select 1 from announcement_squads s join squad_members sm on sm.squad_id = s.squad_id and sm.user_id = auth.uid()
        where s.announcement_id = a.id)));
$$;
drop policy if exists read_own_club on announcements;
drop policy if exists read_own_club_or_squad on announcements;
create policy read_own_club_or_squad on announcements for select to authenticated using (can_see_announcement(id));
alter table announcement_squads enable row level security;
drop policy if exists read_with_announcement on announcement_squads;
create policy read_with_announcement on announcement_squads for select to authenticated using (can_see_announcement(announcement_id));

-- For the whole club (no squads) or some squads.
create or replace function post_announcement(p_heading text, p_message text, p_expires_at timestamptz, p_alert boolean, p_squads uuid[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_id uuid;
  v_squads uuid[];
begin
  select club_id into v_club from profiles where id = auth.uid();
  if v_club is null or not is_club_coach(v_club) then raise exception 'Only your club''s coaches can post announcements.'; end if;
  if p_expires_at <= now() then raise exception 'Choose a time in the future for it to come off the Feed.'; end if;
  select coalesce(array_agg(id), '{}') into v_squads from squads where id = any(coalesce(p_squads, '{}')) and club_id = v_club;
  if cardinality(coalesce(p_squads, '{}')) > 0 and cardinality(v_squads) = 0 then raise exception 'Choose at least one squad.'; end if;
  insert into announcements (club_id, heading, message, expires_at, created_by, audience)
  values (v_club, btrim(p_heading), nullif(btrim(coalesce(p_message, '')), ''), p_expires_at, auth.uid(),
          case when cardinality(v_squads) > 0 then 'squads' else 'club' end)
  returning id into v_id;
  insert into announcement_squads (announcement_id, squad_id) select v_id, unnest(v_squads);
  if coalesce(p_alert, false) then
    begin
      insert into notifications (recipient_id, actor_id, kind, club_id, announcement_id)
      select p.id, auth.uid(), 'announcement', v_club, v_id
      from profiles p
      where p.club_id = v_club and p.is_rower and p.id <> auth.uid()
        and (cardinality(v_squads) = 0 or exists (
          select 1 from squad_members sm where sm.user_id = p.id and sm.squad_id = any(v_squads)))
        and not exists (
          select 1 from blocks b
          where (b.blocker_id = p.id and b.blocked_id = auth.uid())
             or (b.blocker_id = auth.uid() and b.blocked_id = p.id)
        );
    exception when others then
      raise warning 'announcement alerts: %', sqlerrm;
    end;
  end if;
  return v_id;
end $$;

-- The iPhone's: the whole club.
create or replace function post_announcement(p_heading text, p_message text, p_expires_at timestamptz, p_alert boolean)
returns uuid
language sql security definer set search_path = public as $$
  select post_announcement(p_heading, p_message, p_expires_at, p_alert, '{}'::uuid[]);
$$;

-- The web's edit, which can change who it's for. The iPhone's keeps the squads (update_announcement with four values).
create or replace function update_announcement(p_announcement uuid, p_heading text, p_message text, p_expires_at timestamptz, p_squads uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_squads uuid[];
begin
  select club_id into v_club from announcements where id = p_announcement;
  if v_club is null or not can_manage_announcements(v_club) then
    raise exception 'Only your club''s coaches can change announcements.';
  end if;
  perform update_announcement(p_announcement, p_heading, p_message, p_expires_at);
  select coalesce(array_agg(id), '{}') into v_squads from squads where id = any(coalesce(p_squads, '{}')) and club_id = v_club;
  if cardinality(coalesce(p_squads, '{}')) > 0 and cardinality(v_squads) = 0 then raise exception 'Choose at least one squad.'; end if;
  update announcements set audience = case when cardinality(v_squads) > 0 then 'squads' else 'club' end where id = p_announcement;
  delete from announcement_squads where announcement_id = p_announcement;
  insert into announcement_squads (announcement_id, squad_id) select p_announcement, unnest(v_squads);
end $$;

-- MARK: - 9. Who may call what

do $$
declare
  f text;
begin
  -- Helpers: only other functions call them.
  foreach f in array array[
    'practices_set_activity()', 'practice_is_removable(uuid)', 'drop_practice(uuid)',
    'move_practice_contents(uuid, timestamptz)', 'outing_for_water(uuid, boolean)', 'hand_over_outing(uuid, uuid)', 'sync_erg_practice(uuid)',
    'attendance_responses_answered_by()', 'can_change_rower_note(uuid)', 'set_current_entered_test(uuid, text)',
    'record_entered_test(uuid, text, int, bigint, date, uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'save_outing(uuid, boolean, text, text, text, text, timestamptz, timestamptz, uuid[], date, boolean, text)',
    'save_erg_session(uuid, text, date, time, text, text, text, jsonb, text, uuid[], uuid[], boolean, int, text, boolean, text)',
    'coach_respond_practice(uuid, uuid, text, text)', 'log_reminder(uuid, uuid[])',
    'set_follow_up_done(uuid, text, text, boolean)', 'save_session_note(uuid, text, timestamptz)',
    'add_rower_note(uuid, text, uuid, uuid)', 'update_rower_note(uuid, text)', 'delete_rower_note(uuid)',
    'record_test_times(uuid, jsonb)', 'can_see_announcement(uuid)',
    'post_announcement(text, text, timestamptz, boolean, uuid[])',
    'update_announcement(uuid, text, text, timestamptz, uuid[])'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke insert, update, delete on practice_reminders, follow_up_done, session_notes, rower_notes, entered_test_history,
  announcement_squads from anon, authenticated;

-- MARK: - 10. Water sessions still to come

do $$
declare
  v_session uuid;
  v_outing uuid;
begin
  -- No race and never linked. No alert, and the outing's two-hour reminder is off.
  for v_session in
    select id from water_sessions where event_id is null and practice_id is null and ends_at > now() order by starts_at, created_at
  loop
    v_outing := outing_for_water(v_session, false);
    update water_sessions set practice_id = v_outing where id = v_session;
  end loop;
end $$;

commit;

-- The API sees the new tables and functions straight away.
notify pgrst, 'reload schema';

-- What was made: one row per outing. Empty is fine.
select pr.starts_at, pr.title, pr.place, c.name as club
from practices pr join clubs c on c.id = pr.club_id
where pr.made_by_water is not null and pr.ends_at > now() order by pr.starts_at;
