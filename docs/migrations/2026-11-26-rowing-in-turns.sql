-- Rowing in turns (decision 112, user 2026-11-26). Run once in the Supabase SQL editor, staging
-- first, BEFORE installing the build that needs it. Safe to run again.
--
-- Several rowers share one erg and take turns; one of them photographs the monitor and posts, and
-- every rower gets their own post of the pieces they rowed. The posts go live straight away and
-- each rower can correct or delete theirs afterwards (Check your splits, Task 9).
--
--   1. sessions.turns_group (shared by every post from one upload) and sessions.posted_by (the
--      poster, on every post in the group). Only post_turns_session() sets them; an owner can't
--      point their own post at someone else.
--   2. Notifications gain 'turns_post': "Sam posted your erg session" for every rower but the
--      poster. sessions_notify() no longer sends 'club_post' alerts about a turns post to the
--      other rowers of the same upload (they were there).
--   3. Photos: the photos live once, in the poster's folder (<poster>/<group>/<n>.jpg). Anyone who
--      can read a turns post whose segment points at a photo in that upload's folder can now read
--      that photo, so the other rowers' posts show it to their own followers and clubmates.
--   4. delete_session() returns only the photo paths no other session still points at (so the
--      app never removes a photo someone else's post shows), and now includes a piece's next
--      screens (screen_photo_paths), which were left behind before.
--   5. post_turns_session(p jsonb): writes every rower's session, segment, daily totals, test
--      results (PBs worked out per rower), tags and notification in one transaction, after
--      checking that the caller is the poster and may post for each of the others.
--   6. correct_turns_session(...) (Check your splits, Task 9): a rower someone else posted for
--      corrects or removes their reps. Totals, split, daily totals, test results and the PB flag
--      move with them; it sends no new notifications.
--
-- Known and accepted: if the poster deletes their ACCOUNT, delete-account removes their photo
-- folder, and the other rowers' posts lose their photos (their numbers stay).
--
-- Who may be posted for: a clubmate who rows (same club, is_rower), or a friend — the poster and
-- the rower follow each other (both follows accepted) — with no block either way. At most 8 rowers. Numbers faster than 0:50 per
-- 500m, over 100 km or over a day are refused, and the session must be dated today (±1 day).

begin;

-- MARK: - 1. Columns

alter table sessions add column if not exists turns_group uuid;
alter table sessions add column if not exists posted_by uuid references profiles on delete set null;
create index if not exists sessions_turns_group_idx on sessions (turns_group) where turns_group is not null;

-- Only post_turns_session() sets them (it turns rp.turns_post on for its own transaction). On any
-- other insert they're cleared; on an update they keep their value, except that clearing one is
-- allowed (the posted_by foreign key does that when the poster's account goes).
create or replace function sessions_guard_turns()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('rp.turns_post', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.posted_by := null;
    new.turns_group := null;
  else
    if new.posted_by is not null then new.posted_by := old.posted_by; end if;
    if new.turns_group is not null then new.turns_group := old.turns_group; end if;
  end if;
  return new;
end $$;

drop trigger if exists sessions_guard_turns on sessions;
create trigger sessions_guard_turns
  before insert or update of posted_by, turns_group on sessions
  for each row execute function sessions_guard_turns();

-- Photo lookups by path (the read policy and delete_session below).
create index if not exists segments_monitor_photo_path_idx on segments (monitor_photo_path)
  where monitor_photo_path is not null;
create index if not exists segments_screen_photo_paths_idx on segments using gin (screen_photo_paths)
  where screen_photo_paths is not null;

-- MARK: - 2. Notifications

-- Every kind so far (2026-10-18-rank-change-alerts.sql), plus 'turns_post'.
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('comment', 'reply', 'pb', 'club_post', 'club_invite', 'new_workout',
                  'new_practice', 'practice_changed', 'practice_cancelled', 'practice_reminder', 'new_event',
                  'boat_seat', 'announcement', 'rank_change', 'turns_post'));

-- As docs/schema.sql (2026-09-26-notifications.sql), with one addition: a turns post's
-- 'club_post' alert skips the other rowers of the same upload. Every alert still names the post's
-- own rower as the actor, so a post made for Ben reads "Ben posted …", never the poster.
create or replace function sessions_notify()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s sessions%rowtype;
  author_club uuid;
begin
  begin
    select * into s from sessions where id = new.session_id;
    if not found
       or s.posted_at < now() - interval '1 hour'
       or exists (select 1 from notifications n
                  where n.session_id = s.id and n.kind in ('pb', 'club_post')) then
      return new;
    end if;

    if s.is_new_pb then
      insert into notifications (recipient_id, actor_id, kind, session_id)
      select r.id, s.user_id, 'pb', s.id
      from (
        select s.user_id as id
        union
        select f.follower_id from follows f
        where f.followee_id = s.user_id and f.status = 'accepted'
      ) r
      left join notification_settings ns on ns.user_id = r.id
      where coalesce(ns.personal_bests, true)
        and may_notify(r.id, s.user_id, s.id);
    end if;

    select p.club_id into author_club from profiles p where p.id = s.user_id;
    if author_club is not null then
      insert into notifications (recipient_id, actor_id, kind, session_id)
      select p.id, s.user_id, 'club_post', s.id
      from profiles p
      left join notification_settings ns on ns.user_id = p.id
      where p.club_id = author_club
        and p.id <> s.user_id
        and coalesce(ns.club_activity, false)
        and may_notify(p.id, s.user_id, s.id)
        and not exists (select 1 from notifications n
                        where n.session_id = s.id and n.recipient_id = p.id and n.kind = 'pb')
        -- Rowing in turns: the other rowers of the same upload already know.
        and not (s.turns_group is not null and exists (
          select 1 from sessions t where t.turns_group = s.turns_group and t.user_id = p.id));
    end if;
  exception when others then
    -- A notification problem must never stop a session being posted.
    raise warning 'sessions_notify: %', sqlerrm;
  end;
  return new;
end $$;

-- MARK: - 3. Reading a photo another rower's post points at

-- Whether the caller can read a turns post one of whose segments points at this photo, as its
-- monitor photo or one of its next screens. The same rule as the photo's own post
-- (can_read_session: decision 33's visibility, private accounts and posts, blocks, coaches).
--
-- Only turns posts, and only photos in that upload's own folder (<posted_by>/<turns_group>/):
-- anyone can write any path on their own segments, so without this a rower could point a post of
-- theirs at someone else's photo and read it. posted_by and turns_group are only ever set by
-- post_turns_session(), which checks the folder is the caller's. Monitor photos only
-- (<n>.jpg, <n>-<screen>.jpg): never the poster's gallery photos, even if a rower edits their
-- own segment to point at one.
create or replace function can_read_shared_photo(object_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
      select 1 from segments g join sessions s on s.id = g.session_id
      where g.monitor_photo_path = object_name
        and s.posted_by is not null and s.turns_group is not null
        and object_name ~ ('^' || s.posted_by::text || '/' || s.turns_group::text
                           || '/[0-9]{1,3}(-[0-9]{1,3})?\.jpg$')
        and can_read_session(s.id))
    or exists (
      select 1 from segments g join sessions s on s.id = g.session_id
      where g.screen_photo_paths @> array[object_name]
        and s.posted_by is not null and s.turns_group is not null
        and object_name ~ ('^' || s.posted_by::text || '/' || s.turns_group::text
                           || '/[0-9]{1,3}(-[0-9]{1,3})?\.jpg$')
        and can_read_session(s.id));
$$;
revoke all on function can_read_shared_photo(text) from public, anon;
grant execute on function can_read_shared_photo(text) to authenticated;

-- As 2026-10-05-coaching.sql (the two cases kept as they were), plus the shared-photo case.
drop policy if exists read_visible_photos on storage.objects;
create policy read_visible_photos on storage.objects
  for select to authenticated
  using (
    bucket_id in ('monitors', 'selfies')
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or can_read_session(photo_session_id(name))
      or (bucket_id = 'monitors' and can_read_shared_photo(name))
    )
  );

-- MARK: - 4. Deleting a post whose photos another post shows

-- As 2026-11-17-private-posts.sql (a private post's leaderboard metres aren't taken off twice),
-- except the paths returned: every photo of the post (monitor photos, next screens, gallery
-- photos) that no other session's segment still points at. The rows go either way.
create or replace function delete_session(p_session uuid)
returns text[]
language plpgsql security definer set search_path = public as $$
declare
  s sessions%rowtype;
  paths text[];
  ranked_m int;
begin
  select * into s from sessions where id = p_session;
  if not found or s.user_id is distinct from auth.uid() then
    raise exception 'You can only delete your own posts.';
  end if;

  select coalesce(array_agg(distinct p), '{}') into paths from (
    select monitor_photo_path as p from segments
      where session_id = p_session and monitor_photo_path is not null
    union all
    select unnest(screen_photo_paths) from segments
      where session_id = p_session and screen_photo_paths is not null
    union all
    select path from session_photos where session_id = p_session
  ) photos
  where not exists (
      select 1 from segments g
      where g.session_id <> p_session and g.monitor_photo_path = photos.p)
    and not exists (
      select 1 from segments g
      where g.session_id <> p_session and g.screen_photo_paths @> array[photos.p]);

  ranked_m := case when coalesce(s.is_ranked, false) and not s.is_private then s.total_distance_m else 0 end;
  update daily_totals set
    distance_m            = greatest(0, distance_m - s.total_distance_m),
    erg_distance_m        = greatest(0, erg_distance_m - s.total_distance_m),
    session_count         = greatest(0, session_count - 1),
    ranked_distance_m     = greatest(0, ranked_distance_m - ranked_m),
    ranked_erg_distance_m = greatest(0, ranked_erg_distance_m - ranked_m)
  where user_id = s.user_id and day = s.session_date;
  -- A day with nothing left on it goes, so it no longer counts for the streak.
  delete from daily_totals
  where user_id = s.user_id and day = s.session_date and session_count <= 0;

  delete from sessions where id = p_session;
  return paths;
end $$;
revoke all on function delete_session(uuid) from public, anon;
grant execute on function delete_session(uuid) to authenticated;

-- MARK: - 5. Posting for everyone

-- A JSON array of whole numbers (or of text) as a Postgres array, in order; null unless it's an
-- array. Internal helpers for post_turns_session().
create or replace function turns_int_array(j jsonb)
returns int[]
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(j) = 'array' then
    array(select e::int from jsonb_array_elements_text(j) with ordinality as t (e, n) order by n)
  end;
$$;
create or replace function turns_text_array(j jsonb)
returns text[]
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(j) = 'array' then
    array(select e from jsonb_array_elements_text(j) with ordinality as t (e, n) order by n)
  end;
$$;
revoke all on function turns_int_array(jsonb) from public, anon, authenticated;
revoke all on function turns_text_array(jsonb) from public, anon, authenticated;

-- The payload (Rowing Pals/Core/Models/TurnsPostPayload.swift):
--   { group, photo_verified, is_ranked, zone, session_date,
--     rowers: [{ user_id, is_poster, caption?, rpe?, workout_id?, erg_event_id?, workout_label?,
--                visibility,
--                segment: { id, label, distance_m, time_ms, split_ms, rate, is_interval,
--                           rep_times_ms, rep_distances_m, rep_rates,
--                           monitor_photo_path, screen_photo_paths },
--                results: [{ segment_id, distance_key, distance_m, time_ms, split_ms,
--                            is_duration_based }] }] }
-- The poster's own session id is `group`; the others get new ids. Returns every session id, in
-- the payload's rower order. Raises, and writes nothing, on any problem.
--
-- Not trusted from the client: who the poster is (auth.uid()), the label ('main'), position,
-- is_lead, splits (worked out here), whether a result is a timed test and whether it's a PB (both
-- from ranking_tests() and the rower's own earlier results), and the photos (they must be in this
-- upload's folder of the poster's). Results must be one of the rower's own reps (or their whole
-- piece) and meet the test. Caption, RPE, the linked workout, the erg event and the poster's
-- visibility go on the poster's post only; everyone else's is 'everyone'.
create or replace function post_turns_session(p jsonb)
returns uuid[]
language plpgsql security definer set search_path = public as $$
declare
  v_poster uuid := auth.uid();
  v_poster_club uuid;
  v_group uuid;
  v_rowers jsonb;
  v_count int;
  v_photo_verified boolean;
  v_is_ranked boolean;
  v_zone text;
  v_date date;
  v_prefix text;
  v_pattern text;
  r jsonb;
  g jsonb;
  res jsonb;
  v_user uuid;
  v_is_poster boolean;
  v_profile profiles%rowtype;
  v_ids uuid[] := '{}';
  v_users uuid[] := '{}';
  v_session uuid;
  v_segment uuid;
  v_distance int;
  v_time bigint;
  v_rate numeric;
  v_is_interval boolean;
  v_rep_times int[];
  v_rep_dists int[];
  v_rep_rates int[];
  v_monitor text;
  v_screens text[];
  v_test record;
  v_pb boolean;
  v_earlier_count int;
  v_earlier_max_m int;
  v_earlier_min_ms bigint;
  i int;
begin
  -- MARK: Who is posting, and for whom

  if v_poster is null then raise exception 'Sign in to post.'; end if;
  v_group := (p ->> 'group')::uuid;
  v_rowers := p -> 'rowers';
  if v_group is null or jsonb_typeof(v_rowers) is distinct from 'array' then
    raise exception 'That post is missing its rowers.';
  end if;
  v_count := jsonb_array_length(v_rowers);
  if v_count > 8 then raise exception 'Too many rowers.'; end if;
  if v_count < 2 then raise exception 'Pick at least one person you rowed with.'; end if;
  if exists (select 1 from jsonb_array_elements(v_rowers) e where e ->> 'user_id' is null) then
    raise exception 'That post is missing a rower.';
  end if;
  if (select count(distinct (e ->> 'user_id')::uuid) from jsonb_array_elements(v_rowers) e) <> v_count then
    raise exception 'Each rower can only be in the turns once.';
  end if;
  if (select count(*) from jsonb_array_elements(v_rowers) e
      where coalesce((e ->> 'is_poster')::boolean, false)) <> 1
     or not exists (select 1 from jsonb_array_elements(v_rowers) e
                    where coalesce((e ->> 'is_poster')::boolean, false)
                      and (e ->> 'user_id')::uuid = v_poster) then
    raise exception 'You can only post as yourself.';
  end if;

  select club_id into v_poster_club from profiles where id = v_poster;
  if not found then raise exception 'Finish setting up your profile first.'; end if;

  for r in select e from jsonb_array_elements(v_rowers) e loop
    v_user := (r ->> 'user_id')::uuid;
    continue when v_user = v_poster;
    select * into v_profile from profiles where id = v_user;
    if not found then raise exception 'You can''t post for this rower.'; end if;
    if not (
         (v_poster_club is not null and v_profile.club_id = v_poster_club and v_profile.is_rower)
         -- A friend: each follows the other (decision 95). A one-way follow is not enough, since
         -- following a public rower is accepted at once (user, 2026-11-26).
         or (exists (select 1 from follows f
                     where f.follower_id = v_poster and f.followee_id = v_user and f.status = 'accepted')
             and exists (select 1 from follows f
                         where f.follower_id = v_user and f.followee_id = v_poster and f.status = 'accepted'))
       )
       or exists (select 1 from blocks b
                  where (b.blocker_id = v_poster and b.blocked_id = v_user)
                     or (b.blocker_id = v_user and b.blocked_id = v_poster)) then
      raise exception 'You can''t post for %.', v_profile.display_name;
    end if;
  end loop;

  -- MARK: The session as a whole

  v_photo_verified := coalesce((p ->> 'photo_verified')::boolean, false);
  -- Only a photographed session ranks, as in the app.
  v_is_ranked := coalesce((p ->> 'is_ranked')::boolean, false) and v_photo_verified;
  v_zone := p ->> 'zone';
  v_date := (p ->> 'session_date')::date;
  -- The poster's local day; a day either side allows for time zones. Never back-dated for others.
  if v_date is null or abs(v_date - current_date) > 1 then
    raise exception 'A session rowed in turns has to be posted the same day.';
  end if;
  if exists (select 1 from sessions where id = v_group) then
    raise exception 'That session has already been posted.';
  end if;

  -- Every photo must be one this upload put in the poster's folder.
  v_prefix := v_poster::text || '/' || v_group::text || '/';
  v_pattern := '^' || v_prefix || '[0-9]{1,3}(-[0-9]{1,3})?\.jpg$';

  -- MARK: Check every rower's numbers before writing anything

  for r in select e from jsonb_array_elements(v_rowers) e loop
    select * into v_profile from profiles where id = (r ->> 'user_id')::uuid;
    g := r -> 'segment';
    if g is null or jsonb_typeof(g) <> 'object' or g ->> 'id' is null then
      raise exception 'Every rower needs their pieces.';
    end if;
    v_segment := (g ->> 'id')::uuid;
    v_distance := (g ->> 'distance_m')::int;
    v_time := (g ->> 'time_ms')::bigint;
    v_rate := coalesce((g ->> 'rate')::numeric, 0);
    if v_distance is null or v_distance <= 0 or v_time is null or v_time <= 0 then
      raise exception 'Every rower needs metres and a time.';
    end if;
    -- Nobody can be given numbers no rower could row: under 0:50 per 500m, or a day-long piece.
    if v_time < v_distance::bigint * 100 or v_distance > 100000 or v_time > 86400000 then
      raise exception 'Those numbers can''t be right. Check the pieces.';
    end if;
    if v_rate < 0 or v_rate > 99.9 then raise exception 'A rate must be between 0 and 99.'; end if;
    v_is_interval := coalesce((g ->> 'is_interval')::boolean, false);
    if v_is_interval then
      v_rep_times := turns_int_array(g -> 'rep_times_ms');
      v_rep_dists := turns_int_array(g -> 'rep_distances_m');
      v_rep_rates := turns_int_array(g -> 'rep_rates');
      if v_rep_times is null or v_rep_dists is null
         or cardinality(v_rep_times) <> cardinality(v_rep_dists)
         or cardinality(v_rep_times) not between 1 and 100
         or exists (select 1 from unnest(v_rep_times) x where x is null or x <= 0)
         or exists (select 1 from unnest(v_rep_dists) x where x is null or x <= 0)
         or exists (select 1 from unnest(v_rep_dists, v_rep_times) as e (d, t) where e.t < e.d::bigint * 100)
         or (select sum(x) from unnest(v_rep_times) x) <> v_time
         or (select sum(x) from unnest(v_rep_dists) x) <> v_distance
         or (v_rep_rates is not null and (
               cardinality(v_rep_rates) <> cardinality(v_rep_times)
               or exists (select 1 from unnest(v_rep_rates) x where x is null or x < 0 or x > 99))) then
        raise exception 'A rower''s reps don''t add up to their total.';
      end if;
    end if;

    v_monitor := nullif(g ->> 'monitor_photo_path', '');
    v_screens := turns_text_array(g -> 'screen_photo_paths');
    if (v_monitor is not null and v_monitor !~ v_pattern)
       or coalesce(cardinality(v_screens), 0) > 50
       or exists (select 1 from unnest(coalesce(v_screens, '{}')) x where x is null or x !~ v_pattern) then
      raise exception 'A photo on that post isn''t yours.';
    end if;

    if jsonb_typeof(coalesce(r -> 'results', '[]')) <> 'array' then
      raise exception 'That post''s results are unreadable.';
    end if;
    if v_is_ranked then
      if (select count(*) from jsonb_array_elements(coalesce(r -> 'results', '[]')))
         <> (select count(distinct x ->> 'distance_key') from jsonb_array_elements(coalesce(r -> 'results', '[]')) x) then
        raise exception 'One result per test.';
      end if;
      for res in select x from jsonb_array_elements(coalesce(r -> 'results', '[]')) x loop
        if (res ->> 'segment_id')::uuid is distinct from v_segment then
          raise exception 'A result doesn''t belong to its rower.';
        end if;
        select * into v_test from ranking_tests(v_profile.club_id) t where t.key = res ->> 'distance_key';
        if not found then raise exception 'That result isn''t a test.'; end if;
        -- One of the rower's own reps (or their whole piece), and it meets the test.
        if not (
             (v_is_interval and exists (
                select 1 from unnest(v_rep_dists, v_rep_times) as e (d, t)
                where e.d = (res ->> 'distance_m')::int and e.t = (res ->> 'time_ms')::bigint))
             or (not v_is_interval
                 and (res ->> 'distance_m')::int = v_distance and (res ->> 'time_ms')::bigint = v_time)
           )
           or not (
             (v_test.distance_m is not null and (res ->> 'distance_m')::int = v_test.distance_m)
             or (v_test.duration_ms is not null
                 and abs((res ->> 'time_ms')::bigint - v_test.duration_ms)
                     <= greatest(least(2000, v_test.duration_ms / 20), v_test.duration_ms / 100))
           ) then
          raise exception 'A result doesn''t match its rower''s pieces.';
        end if;
      end loop;
    end if;
  end loop;

  -- MARK: Write: every session first, so the alerts below can see the whole group

  perform set_config('rp.turns_post', 'on', true);

  for r in select e from jsonb_array_elements(v_rowers) e loop
    v_user := (r ->> 'user_id')::uuid;
    v_is_poster := v_user = v_poster;
    v_session := case when v_is_poster then v_group else gen_random_uuid() end;
    v_ids := v_ids || v_session;
    v_users := v_users || v_user;
    select * into v_profile from profiles where id = v_user;
    g := r -> 'segment';
    v_distance := (g ->> 'distance_m')::int;
    v_time := (g ->> 'time_ms')::bigint;

    -- A new PB: any result beating every earlier one of this rower's for its test.
    v_pb := false;
    if v_is_ranked and v_profile.gender is not null then
      for res in select x from jsonb_array_elements(coalesce(r -> 'results', '[]')) x loop
        select * into v_test from ranking_tests(v_profile.club_id) t where t.key = res ->> 'distance_key';
        select count(*), max(tr.distance_m), min(tr.time_ms)
          into v_earlier_count, v_earlier_max_m, v_earlier_min_ms
          from test_results tr
          where tr.user_id = v_user and tr.distance_key = res ->> 'distance_key';
        if v_earlier_count = 0
           or (v_test.duration_ms is not null and (res ->> 'distance_m')::int > v_earlier_max_m)
           or (v_test.duration_ms is null and (res ->> 'time_ms')::bigint < v_earlier_min_ms) then
          v_pb := true;
        end if;
      end loop;
    end if;

    insert into sessions (
      id, user_id, type, caption, visibility, workout_label, zone, rpe,
      total_distance_m, total_time_ms, avg_split_ms, avg_rate,
      photo_verified, logged_late, captured_at, session_date, is_new_pb,
      workout_id, is_ranked, erg_event_id, posted_by, turns_group
    ) values (
      v_session, v_user, 'erg',
      case when v_is_poster then nullif(r ->> 'caption', '') end,
      case when v_is_poster then coalesce((r ->> 'visibility')::post_visibility, 'everyone') else 'everyone' end,
      case when v_is_poster then coalesce(nullif(r ->> 'workout_label', ''), v_zone) else v_zone end,
      v_zone,
      case when v_is_poster then (r ->> 'rpe')::numeric end,
      v_distance, v_time,
      round(v_time * 500.0 / v_distance)::int,
      round(coalesce((g ->> 'rate')::numeric, 0), 1),
      v_photo_verified, false, now(), v_date, v_pb,
      case when v_is_poster then (r ->> 'workout_id')::uuid end,
      v_is_ranked,
      case when v_is_poster then (r ->> 'erg_event_id')::uuid end,
      v_poster, v_group
    );
  end loop;

  -- MARK: Write: each rower's segment, results, totals, tags and alert

  i := 0;
  for r in select e from jsonb_array_elements(v_rowers) e loop
    i := i + 1;
    v_user := v_users[i];
    v_session := v_ids[i];
    v_is_poster := v_user = v_poster;
    select * into v_profile from profiles where id = v_user;
    g := r -> 'segment';
    v_segment := (g ->> 'id')::uuid;
    v_distance := (g ->> 'distance_m')::int;
    v_time := (g ->> 'time_ms')::bigint;
    v_is_interval := coalesce((g ->> 'is_interval')::boolean, false);
    v_rep_times := case when v_is_interval then turns_int_array(g -> 'rep_times_ms') end;
    v_rep_dists := case when v_is_interval then turns_int_array(g -> 'rep_distances_m') end;
    v_rep_rates := case when v_is_interval then turns_int_array(g -> 'rep_rates') end;
    v_screens := turns_text_array(g -> 'screen_photo_paths');
    if cardinality(v_screens) = 0 then v_screens := null; end if;

    -- Position 0, so sessions_notify() runs for it (PB and club alerts, as for any post).
    insert into segments (
      id, session_id, label, position, distance_m, time_ms, split_ms, rate,
      monitor_photo_path, ocr_confidence, was_edited, is_lead,
      is_interval, rep_times_ms, rep_distances_m, rep_rates, screen_photo_paths
    ) values (
      v_segment, v_session, 'main', 0, v_distance, v_time,
      round(v_time * 500.0 / v_distance)::int,
      round(coalesce((g ->> 'rate')::numeric, 0), 1),
      nullif(g ->> 'monitor_photo_path', ''), null, false, true,
      v_is_interval, v_rep_times, v_rep_dists, v_rep_rates, v_screens
    );

    -- Test results, with the rower's own gender and category at the time. None without a
    -- gender, as in the app.
    if v_is_ranked and v_profile.gender is not null then
      insert into test_results (
        user_id, session_id, segment_id, distance_key, distance_m, time_ms, split_ms,
        gender_at_time, category_at_time
      )
      select v_user, v_session, v_segment, x ->> 'distance_key',
             (x ->> 'distance_m')::int, (x ->> 'time_ms')::bigint,
             round((x ->> 'time_ms')::bigint * 500.0 / (x ->> 'distance_m')::int)::int,
             v_profile.gender, v_profile.category
      from jsonb_array_elements(coalesce(r -> 'results', '[]')) x;
    end if;

    -- As the app's addToDailyTotal: the personal columns always, the leaderboard ones when ranked.
    insert into daily_totals (
      user_id, day, distance_m, erg_distance_m, session_count, ranked_distance_m, ranked_erg_distance_m
    ) values (
      v_user, v_date, v_distance, v_distance, 1,
      case when v_is_ranked then v_distance else 0 end,
      case when v_is_ranked then v_distance else 0 end
    )
    on conflict (user_id, day) do update set
      distance_m            = daily_totals.distance_m + excluded.distance_m,
      erg_distance_m        = daily_totals.erg_distance_m + excluded.erg_distance_m,
      session_count         = daily_totals.session_count + 1,
      ranked_distance_m     = daily_totals.ranked_distance_m + excluded.ranked_distance_m,
      ranked_erg_distance_m = daily_totals.ranked_erg_distance_m + excluded.ranked_erg_distance_m;

    -- Tagged with the other rowers, in turn order (the app lists tags by created_at).
    insert into session_tags (session_id, user_id, created_at)
    select v_session, u.id, now() + u.n * interval '1 millisecond'
    from unnest(v_users) with ordinality as u (id, n)
    where u.id <> v_user
    on conflict (session_id, user_id) do nothing;

    if not v_is_poster then
      insert into notifications (recipient_id, actor_id, kind, session_id)
      values (v_user, v_poster, 'turns_post', v_session);
    end if;
  end loop;

  perform set_config('rp.turns_post', 'off', true);
  return v_ids;
end $$;
revoke all on function post_turns_session(jsonb) from public, anon;
grant execute on function post_turns_session(jsonb) to authenticated;

-- MARK: - 6. Check your splits

-- A rower someone else posted for (posted_by set, and not themselves) replaces their reps with
-- corrected ones, or removes some. Only their own post, only one made for them: never the
-- poster's own post, and never a post they made alone. A continuous piece is one rep and stays
-- continuous. They can correct or remove reps, never add one.
--
-- The same limits as post_turns_session(): no split faster than 0:50 per 500m, no more than
-- 100 km or a day. The segment's and session's totals, split and rate are worked out again here,
-- the segment is marked edited, and that day's daily_totals move by the change in metres (the
-- leaderboard columns only when the post is ranked and not private, as set_session_private()
-- left them). The post's test results are replaced by p_results, each checked as
-- post_turns_session() checks them (one of these reps, a test of the rower's club, within the
-- same tolerance), and is_new_pb is worked out again against the rower's other posts. No
-- notification is added: sessions_notify() only runs when a post's first segment is inserted.
create or replace function correct_turns_session(
  p_session uuid, p_rep_times_ms int[], p_rep_distances_m int[], p_rep_rates int[], p_results jsonb
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s sessions%rowtype;
  g segments%rowtype;
  v_profile profiles%rowtype;
  v_results jsonb := coalesce(p_results, '[]'::jsonb);
  v_count int;
  v_max_reps int;
  v_distance int;
  v_time bigint;
  v_rate numeric;
  v_split int;
  v_change int;
  v_ranked_change int;
  v_gender rower_gender;
  v_category rower_category;
  res jsonb;
  v_test record;
  v_pb boolean := false;
  v_earlier_count int;
  v_earlier_max_m int;
  v_earlier_min_ms bigint;
begin
  select * into s from sessions where id = p_session for update;
  if not found
     or auth.uid() is null
     or s.user_id is distinct from auth.uid()
     or s.posted_by is null
     or s.posted_by = s.user_id then
    raise exception 'You can only check splits on a post made for you.';
  end if;

  -- A turns post has one segment, its Main piece.
  select count(*) into v_count from segments where session_id = p_session;
  select * into g from segments where session_id = p_session order by position limit 1 for update;
  if not found or v_count <> 1 then
    raise exception 'You can only check splits on a post made for you.';
  end if;

  -- MARK: The reps

  if p_rep_times_ms is null or p_rep_distances_m is null
     or coalesce(cardinality(p_rep_times_ms), 0) < 1 or coalesce(cardinality(p_rep_distances_m), 0) < 1 then
    raise exception 'Keep at least one rep, or delete the post.';
  end if;
  v_count := cardinality(p_rep_times_ms);
  if cardinality(p_rep_distances_m) <> v_count
     or (p_rep_rates is not null and cardinality(p_rep_rates) <> v_count)
     or exists (select 1 from unnest(p_rep_times_ms) x where x is null or x <= 0)
     or exists (select 1 from unnest(p_rep_distances_m) x where x is null or x <= 0) then
    raise exception 'Every rep needs a time and metres.';
  end if;
  -- Correct or remove, never add: no more reps than the post had (a continuous piece is one).
  v_max_reps := case when g.is_interval then coalesce(cardinality(g.rep_times_ms), 1) else 1 end;
  if v_count > v_max_reps then
    raise exception 'You can correct or remove reps, not add them.';
  end if;

  v_distance := (select sum(x) from unnest(p_rep_distances_m) x);
  v_time := (select sum(x::bigint) from unnest(p_rep_times_ms) x);
  -- As post_turns_session(): nothing faster than 0:50 per 500m, over 100 km or over a day.
  if v_time < v_distance::bigint * 100 or v_distance > 100000 or v_time > 86400000
     or exists (select 1 from unnest(p_rep_distances_m, p_rep_times_ms) as e (d, t)
                where e.t::bigint < e.d::bigint * 100) then
    raise exception 'Those numbers can''t be right. Check the pieces.';
  end if;
  if p_rep_rates is not null
     and exists (select 1 from unnest(p_rep_rates) x where x is null or x < 0 or x > 99) then
    raise exception 'A rate must be between 0 and 99.';
  end if;

  -- The rate: an interval's mean read rate, to 0.1 (as the app works it out when posting); a
  -- continuous piece keeps the monitor's.
  if g.is_interval then
    v_rate := coalesce((select round(avg(x), 1) from unnest(p_rep_rates) x where x > 0), 0);
  else
    v_rate := g.rate;
  end if;
  v_split := round(v_time * 500.0 / v_distance)::int;

  -- MARK: The results, checked before anything is written

  if jsonb_typeof(v_results) <> 'array' then
    raise exception 'That post''s results are unreadable.';
  end if;
  select * into v_profile from profiles where id = s.user_id;
  if coalesce(s.is_ranked, false) then
    if (select count(*) from jsonb_array_elements(v_results))
       <> (select count(distinct x ->> 'distance_key') from jsonb_array_elements(v_results) x) then
      raise exception 'One result per test.';
    end if;
    for res in select x from jsonb_array_elements(v_results) x loop
      if (res ->> 'segment_id')::uuid is distinct from g.id then
        raise exception 'A result doesn''t belong to its rower.';
      end if;
      select * into v_test from ranking_tests(v_profile.club_id) t where t.key = res ->> 'distance_key';
      if not found then raise exception 'That result isn''t a test.'; end if;
      -- One of the corrected reps (a continuous piece's is the whole piece), and it meets the test.
      if not exists (
           select 1 from unnest(p_rep_distances_m, p_rep_times_ms) as e (d, t)
           where e.d = (res ->> 'distance_m')::int and e.t::bigint = (res ->> 'time_ms')::bigint)
         or not (
           (v_test.distance_m is not null and (res ->> 'distance_m')::int = v_test.distance_m)
           or (v_test.duration_ms is not null
               and abs((res ->> 'time_ms')::bigint - v_test.duration_ms)
                   <= greatest(least(2000, v_test.duration_ms / 20), v_test.duration_ms / 100))
         ) then
        raise exception 'A result doesn''t match its rower''s pieces.';
      end if;
    end loop;
  end if;

  -- MARK: Write

  update segments set
    distance_m      = v_distance,
    time_ms         = v_time,
    split_ms        = v_split,
    rate            = round(coalesce(v_rate, 0), 1),
    was_edited      = true,
    rep_times_ms    = case when g.is_interval then p_rep_times_ms end,
    rep_distances_m = case when g.is_interval then p_rep_distances_m end,
    rep_rates       = case when g.is_interval then p_rep_rates end
  where id = g.id;

  -- The day's totals move by the change; the leaderboard ones only while the post counts there.
  v_change := v_distance - s.total_distance_m;
  v_ranked_change := case when coalesce(s.is_ranked, false) and not s.is_private then v_change else 0 end;
  if v_change <> 0 then
    update daily_totals set
      distance_m            = greatest(0, distance_m + v_change),
      erg_distance_m        = greatest(0, erg_distance_m + v_change),
      ranked_distance_m     = greatest(0, ranked_distance_m + v_ranked_change),
      ranked_erg_distance_m = greatest(0, ranked_erg_distance_m + v_ranked_change)
    where user_id = s.user_id and day = s.session_date;
  end if;

  -- The results: replaced, with the rower's gender and category as they were when it was posted
  -- (as they are now if it had none). None without a gender, as when posting.
  select tr.gender_at_time, tr.category_at_time into v_gender, v_category
    from test_results tr where tr.session_id = p_session limit 1;
  v_gender := coalesce(v_gender, v_profile.gender);
  v_category := coalesce(v_category, v_profile.category);
  delete from test_results where session_id = p_session;

  if coalesce(s.is_ranked, false) and v_gender is not null then
    -- A new PB: any result beating every one of the rower's other posts for its test.
    for res in select x from jsonb_array_elements(v_results) x loop
      select * into v_test from ranking_tests(v_profile.club_id) t where t.key = res ->> 'distance_key';
      select count(*), max(tr.distance_m), min(tr.time_ms)
        into v_earlier_count, v_earlier_max_m, v_earlier_min_ms
        from test_results tr
        where tr.user_id = s.user_id and tr.distance_key = res ->> 'distance_key'
          and tr.session_id <> p_session;
      if v_earlier_count = 0
         or (v_test.duration_ms is not null and (res ->> 'distance_m')::int > v_earlier_max_m)
         or (v_test.duration_ms is null and (res ->> 'time_ms')::bigint < v_earlier_min_ms) then
        v_pb := true;
      end if;
    end loop;

    insert into test_results (
      user_id, session_id, segment_id, distance_key, distance_m, time_ms, split_ms,
      gender_at_time, category_at_time
    )
    select s.user_id, p_session, g.id, x ->> 'distance_key',
           (x ->> 'distance_m')::int, (x ->> 'time_ms')::bigint,
           round((x ->> 'time_ms')::bigint * 500.0 / (x ->> 'distance_m')::int)::int,
           v_gender, v_category
    from jsonb_array_elements(v_results) x;
  end if;

  -- Never posted_by or turns_group: those stay as post_turns_session() set them.
  update sessions set
    total_distance_m = v_distance,
    total_time_ms    = v_time,
    avg_split_ms     = v_split,
    avg_rate         = round(coalesce(v_rate, 0), 1),
    is_new_pb        = v_pb
  where id = p_session;
end $$;
revoke all on function correct_turns_session(uuid, int[], int[], int[], jsonb) from public, anon;
grant execute on function correct_turns_session(uuid, int[], int[], int[], jsonb) to authenticated;

commit;

-- The API sees the new columns and functions straight away.
notify pgrst, 'reload schema';
