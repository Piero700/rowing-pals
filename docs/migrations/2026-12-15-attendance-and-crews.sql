-- Quiet sessions, the weekly question, asking for a crew, and the cox's boats (decision 131). Run once in the Supabase
-- SQL editor, staging first, after 2026-12-15-web-phase-2.sql. Safe to run again.
-- Spec: docs/superpowers/specs/2026-12-15-attendance-crews-cox-design.md
--
--   1. A new session or workout alerts nobody. Boats, races, changes, cancellations and reminders still do.
--   2. A workout outside any session rowers answer for has a reminder of its own.
--   3. Once a week rowers with unanswered sessions are asked which they can make next week, on the club's day.
--   4. Coaches ask chosen rowers for a crew. The answer is the session's own Available or Can't.
--   5. A cox sees every published boat in their club.
-- Then deploy send-push, which writes the two new alerts (docs/testing/web-review-phase-2.md, section 2).

begin;

do $$
begin
  if to_regclass('public.announcement_squads') is null then
    raise exception 'Run 2026-12-15-web-phase-2.sql first, then this file.';
  end if;
end $$;

-- MARK: - 1. New sessions are silent

-- As in 2026-10-16-calendar.sql, except that a new practice tells nobody: it waits in the Calendar.
create or replace function notify_practice(p_practice uuid, p_kind text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_kind = 'new_practice' then return; end if;
  insert into notifications (recipient_id, actor_id, kind, club_id, practice_id)
  select a.id, auth.uid(), p_kind, pr.club_id, pr.id
  from practices pr
  cross join lateral practice_audience(pr.id) as a(id)
  where pr.id = p_practice
    and a.id <> auth.uid()
    and not exists (
      select 1 from blocks b
      where (b.blocker_id = a.id and b.blocked_id = auth.uid())
         or (b.blocker_id = auth.uid() and b.blocked_id = a.id)
    );
exception when others then
  -- An alert problem must never stop the practice being saved.
  raise warning 'practice alerts: %', sqlerrm;
end $$;

-- As in 2026-10-05-coaching.sql without its "New workout from your coach" alert.
create or replace function create_workout(
  p_title text, p_date date, p_start_time time, p_description text, p_zone text,
  p_test_key text, p_pieces jsonb, p_audience text, p_squads uuid[], p_rowers uuid[]
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_id uuid;
begin
  select club_id into v_club from profiles where id = auth.uid();
  if v_club is null or not is_club_coach(v_club) then
    raise exception 'Only your club''s coaches can set workouts.';
  end if;
  if coalesce(char_length(btrim(p_title)), 0) = 0 then raise exception 'Give the workout a title.'; end if;
  if p_audience not in ('club', 'squads', 'rowers') then raise exception 'Choose who the workout is for.'; end if;
  if jsonb_typeof(coalesce(p_pieces, '[]'::jsonb)) <> 'array' then raise exception 'Pieces must be a list.'; end if;
  if p_test_key is not null
     and p_test_key not in ('500m', '1k', '2k', '5k', '6k', '10k', '4min', '30min', '60min')
     and not exists (select 1 from club_tests ct where ct.club_id = v_club and 'club:' || ct.id::text = p_test_key) then
    raise exception 'That test isn''t one of your club''s tests.';
  end if;

  insert into coach_workouts (club_id, created_by, title, workout_date, start_time, description, zone,
                              test_key, pieces, audience)
  values (v_club, auth.uid(), btrim(p_title), p_date, p_start_time,
          nullif(btrim(coalesce(p_description, '')), ''), p_zone, p_test_key,
          coalesce(p_pieces, '[]'::jsonb), p_audience)
  returning id into v_id;

  if p_audience = 'squads' then
    insert into coach_workout_targets (workout_id, squad_id)
      select v_id, s.id from squads s where s.id = any(coalesce(p_squads, '{}')) and s.club_id = v_club;
    if not found then raise exception 'Choose at least one squad.'; end if;
  elsif p_audience = 'rowers' then
    insert into coach_workout_targets (workout_id, user_id)
      select v_id, p.id from profiles p
      where p.id = any(coalesce(p_rowers, '{}')) and p.club_id = v_club and p.is_rower;
    if not found then raise exception 'Choose at least one rower.'; end if;
  end if;
  return v_id;
end $$;

-- MARK: - 2. Asking for a crew: what is kept

create table if not exists crew_requests (
  id          uuid primary key default gen_random_uuid(),
  practice_id uuid not null references practices on delete cascade,
  boat_type   text not null check (boat_rowers(boat_type) is not null),
  asked_by    uuid references profiles on delete set null,
  asked_at    timestamptz not null default now()
);
create index if not exists crew_requests_practice on crew_requests (practice_id, asked_at desc);
create table if not exists crew_request_rowers (
  request_id uuid not null references crew_requests on delete cascade,
  user_id    uuid not null references profiles on delete cascade,
  primary key (request_id, user_id)
);
create index if not exists crew_request_rowers_user on crew_request_rowers (user_id);

-- MARK: - 3. The weekly question: what is kept

-- The day rowers are asked, at 18:00: 1 Monday … 7 Sunday, or null for never.
alter table clubs add column if not exists availability_day smallint default 5;
alter table clubs drop constraint if exists clubs_availability_day_check;
alter table clubs add constraint clubs_availability_day_check check (availability_day between 1 and 7);

-- One row per club and week asked about, so nobody is asked twice.
create table if not exists availability_asks (
  club_id    uuid not null references clubs on delete cascade,
  week_start date not null,
  asked_at   timestamptz not null default now(),
  primary key (club_id, week_start)
);

-- 1 Monday … 7 Sunday, or null for never (coaches only).
create or replace function set_club_availability_day(p_day int)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
begin
  select club_id into v_club from profiles where id = auth.uid();
  if v_club is null or not is_club_coach(v_club) then
    raise exception 'Only your club''s coaches can change when rowers are asked.';
  end if;
  if p_day is not null and p_day not between 1 and 7 then raise exception 'Choose a day of the week.'; end if;
  update clubs set availability_day = p_day where id = v_club;
end $$;

-- MARK: - 4. The alerts

alter table notifications add column if not exists crew_request_id uuid references crew_requests on delete cascade;
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('comment', 'reply', 'pb', 'club_post', 'club_invite', 'new_workout',
                  'new_practice', 'practice_changed', 'practice_cancelled', 'practice_reminder', 'new_event',
                  'boat_seat', 'announcement', 'rank_change', 'turns_post',
                  'workout_reminder', 'availability_ask', 'crew_ask'));

-- A cancelled session keeps its erg workout, but nobody is reminded of it. Asking again, or moving it, reminds again.
alter table coach_workouts add column if not exists remind boolean not null default true;

create or replace function workout_reminds_again()
returns trigger
language plpgsql as $$
begin
  if new.practice_id is not null or new.workout_date is distinct from old.workout_date
     or new.start_time is distinct from old.start_time then
    new.remind := true;
  end if;
  return new;
end $$;
drop trigger if exists workout_reminds_again on coach_workouts;
create trigger workout_reminds_again before update on coach_workouts
  for each row execute function workout_reminds_again();

-- As in web-phase-2, and its workout stops reminding.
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
  update coach_workouts set practice_id = null, remind = false where practice_id = any(v_ids);
  perform notify_practice(p_practice, 'practice_cancelled');
end $$;

-- Workouts no session asks about: 2 hours before the start, or from 08:00 on the day when there is no time.
create or replace function queue_workout_reminders(p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (recipient_id, actor_id, kind, club_id, workout_id)
  select a.id, coalesce(w.created_by, a.id), 'workout_reminder', w.club_id, w.id
  from coach_workouts w
  cross join lateral (select (w.workout_date + w.start_time) at time zone w.time_zone as starts_at,
                             p_now at time zone w.time_zone as local_now) t
  cross join lateral workout_audience(w.id) as a(id)
  left join notification_settings ns on ns.user_id = a.id
  where w.practice_id is null and w.remind
    and w.workout_date between (p_now - interval '1 day')::date and (p_now + interval '1 day')::date
    and case when w.start_time is null
             then w.workout_date = t.local_now::date and t.local_now::time >= '08:00' and t.local_now::time < '20:00'
             else t.starts_at > p_now and t.starts_at <= p_now + interval '2 hours' end
    and coalesce(ns.new_workouts, true)
    and not exists (select 1 from sessions s where s.workout_id = w.id and s.user_id = a.id)
    -- It is done in a session that reminds them itself.
    and not exists (
      select 1 from practices pr
      where pr.club_id = w.club_id and not pr.cancelled and pr.remind
        and t.starts_at >= pr.starts_at and t.starts_at < pr.ends_at
        and a.id in (select practice_audience(pr.id))
    )
    and not exists (
      select 1 from notifications n
      where n.workout_id = w.id and n.recipient_id = a.id and n.kind = 'workout_reminder'
    );
end $$;

-- From 18:00 to 21:00 on the club's day: everyone with a session next week they haven't answered.
create or replace function queue_availability_asks(p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := p_now at time zone 'Europe/London';
  v_club uuid;
  v_week date;
begin
  if v_local::time < '18:00' or v_local::time >= '21:00' then return; end if;
  for v_club, v_week in
    select c.id,
           case when c.week_starts_on = 'sunday'
                then v_local::date - extract(dow from v_local)::int + 7
                else date_trunc('week', v_local)::date + 7 end
    from clubs c
    where c.availability_day = extract(isodow from v_local)
  loop
    continue when exists (select 1 from availability_asks k where k.club_id = v_club
                           -- A new first day of the week never asks twice about the same days.
                           and abs(k.week_start - v_week) < 7);
    insert into notifications (recipient_id, actor_id, kind, club_id)
    select distinct a.id, a.id, 'availability_ask', v_club
    from practices pr
    cross join lateral practice_audience(pr.id) as a(id)
    join profiles p on p.id = a.id
    left join attendance_responses r on r.practice_id = pr.id and r.user_id = a.id
    left join notification_settings ns on ns.user_id = a.id
    where pr.club_id = v_club and not pr.cancelled
      and pr.starts_at >= v_week::timestamp at time zone 'Europe/London'
      and pr.starts_at < (v_week + 7)::timestamp at time zone 'Europe/London'
      and r.answer is null
      -- A coach's account is a rower's too: only one who is in a squad is asked (decision 129).
      and (not coalesce(p.is_coach, false) or exists (select 1 from squad_members sm where sm.user_id = a.id))
      and coalesce(ns.practice_reminders, true);
    -- With nothing to ask about yet, look again until 21:00.
    if found then insert into availability_asks (club_id, week_start) values (v_club, v_week); end if;
  end loop;
end $$;

-- The job already runs this every five minutes (2026-10-16-calendar.sql). A session set less than two hours ahead
-- reminds on the next run. One part failing never stops the others.
create or replace function queue_practice_reminders()
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (recipient_id, actor_id, kind, club_id, practice_id)
  select a.id, coalesce(pr.created_by, a.id), 'practice_reminder', pr.club_id, pr.id
  from practices pr
  cross join lateral practice_audience(pr.id) as a(id)
  left join attendance_responses r on r.practice_id = pr.id and r.user_id = a.id
  left join notification_settings ns on ns.user_id = a.id
  where not pr.cancelled and pr.remind
    and pr.starts_at > now()
    and pr.starts_at <= now() + interval '2 hours'
    and coalesce(r.answer, 'going') <> 'cant'
    and coalesce(ns.practice_reminders, true)
    and not exists (
      select 1 from notifications n
      where n.practice_id = pr.id and n.recipient_id = a.id and n.kind = 'practice_reminder'
    );
  begin
    perform queue_workout_reminders(now());
  exception when others then raise warning 'workout reminders: %', sqlerrm;
  end;
  begin
    perform queue_availability_asks(now());
  exception when others then raise warning 'availability asks: %', sqlerrm;
  end;
end $$;

-- MARK: - 5. Asking for a crew

-- Asks those rowers for a boat in a session still to come. Returns the request's id.
create or replace function ask_for_crew(p_practice uuid, p_boat_type text, p_rowers uuid[])
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  pr practices;
  v_id uuid;
begin
  select * into pr from practices where id = p_practice;
  if pr.id is null or not is_club_coach(pr.club_id) then raise exception 'Only your club''s coaches can ask for a crew.'; end if;
  if pr.cancelled then raise exception 'This session is cancelled.'; end if;
  if pr.starts_at <= now() then raise exception 'This session has started.'; end if;
  if p_boat_type is null or boat_rowers(p_boat_type) is null then raise exception 'Choose a boat.'; end if;

  insert into crew_requests (practice_id, boat_type, asked_by) values (p_practice, p_boat_type, auth.uid()) returning id into v_id;
  insert into crew_request_rowers (request_id, user_id)
    select v_id, a.id from practice_audience(p_practice) as a(id) where a.id = any(coalesce(p_rowers, '{}'));
  if not found then raise exception 'Choose at least one rower this session is for.'; end if;

  begin
    insert into notifications (recipient_id, actor_id, kind, club_id, practice_id, crew_request_id)
    select c.user_id, auth.uid(), 'crew_ask', pr.club_id, pr.id, v_id
    from crew_request_rowers c
    where c.request_id = v_id and c.user_id <> auth.uid()
      and not exists (
        select 1 from blocks b
        where (b.blocker_id = c.user_id and b.blocked_id = auth.uid())
           or (b.blocker_id = auth.uid() and b.blocked_id = c.user_id)
      );
  exception when others then
    raise warning 'crew request alerts: %', sqlerrm;
  end;
  return v_id;
end $$;

-- Whether the request is for me, and whether I coach its club. Functions, so the two tables' rules don't call each other.
create or replace function crew_request_is_mine(p_request uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from crew_request_rowers c where c.request_id = p_request and c.user_id = auth.uid());
$$;
create or replace function coaches_crew_request(p_request uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from crew_requests q join practices pr on pr.id = q.practice_id
    where q.id = p_request and is_club_coach(pr.club_id)
  );
$$;

-- MARK: - 6. The cox's boats

-- Someone in the club whose side is Cox.
create or replace function is_club_cox(p_club uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.club_id = p_club and p.side = 'cox');
$$;
create or replace function cox_can_see_boat(p_boat uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from session_boats b join water_sessions ws on ws.id = b.session_id
    where b.id = p_boat and b.sent_at is not null and is_club_cox(ws.club_id)
  );
$$;
create or replace function cox_can_see_water(p_session uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from session_boats b join water_sessions ws on ws.id = b.session_id
    where ws.id = p_session and b.sent_at is not null and is_club_cox(ws.club_id)
  );
$$;

-- Beside read_coach_or_crew, which is unchanged.
drop policy if exists read_cox on water_sessions;
create policy read_cox on water_sessions for select to authenticated using (cox_can_see_water(id));
drop policy if exists read_cox on session_boats;
create policy read_cox on session_boats for select to authenticated using (cox_can_see_boat(id));
drop policy if exists read_cox on session_boat_seats;
create policy read_cox on session_boat_seats for select to authenticated using (cox_can_see_boat(boat_id));

-- MARK: - Who may read and call what

alter table crew_requests enable row level security;
alter table crew_request_rowers enable row level security;
-- No rules on availability_asks: only the job uses it.
alter table availability_asks enable row level security;
drop policy if exists read_coach_or_asked on crew_requests;
create policy read_coach_or_asked on crew_requests for select to authenticated
  using (crew_request_is_mine(id) or coaches_crew_request(id));
drop policy if exists read_coach_or_mine on crew_request_rowers;
create policy read_coach_or_mine on crew_request_rowers for select to authenticated
  using (user_id = auth.uid() or coaches_crew_request(request_id));
revoke all on crew_requests, crew_request_rowers, availability_asks from anon;
revoke insert, update, delete on crew_requests, crew_request_rowers, availability_asks from authenticated;

revoke all on function notify_practice(uuid, text) from public, anon, authenticated;
revoke all on function queue_practice_reminders() from public, anon, authenticated;
revoke all on function queue_workout_reminders(timestamptz) from public, anon, authenticated;
revoke all on function queue_availability_asks(timestamptz) from public, anon, authenticated;
revoke all on function set_club_availability_day(int) from public, anon;
grant execute on function set_club_availability_day(int) to authenticated;
revoke all on function ask_for_crew(uuid, text, uuid[]) from public, anon;
grant execute on function ask_for_crew(uuid, text, uuid[]) to authenticated;
revoke all on function crew_request_is_mine(uuid) from public, anon;
grant execute on function crew_request_is_mine(uuid) to authenticated;
revoke all on function coaches_crew_request(uuid) from public, anon;
grant execute on function coaches_crew_request(uuid) to authenticated;
revoke all on function is_club_cox(uuid) from public, anon;
grant execute on function is_club_cox(uuid) to authenticated;
revoke all on function cox_can_see_boat(uuid) from public, anon;
grant execute on function cox_can_see_boat(uuid) to authenticated;
revoke all on function cox_can_see_water(uuid) from public, anon;
grant execute on function cox_can_see_water(uuid) to authenticated;

commit;

-- The API sees the new tables and functions straight away.
notify pgrst, 'reload schema';

-- Each club and the day its rowers are asked (5 is Friday).
select name, availability_day from clubs order by name;
