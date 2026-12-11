-- Editing a post (decision 119, user 2026-12-11). Run once in the Supabase SQL editor, staging
-- first, BEFORE using Edit on the phone. Safe to run again.
--
-- edit_session(p_session, p) saves an edited post in one go: its caption, who can see it, zone,
-- effort, label, whether it counts on the leaderboards and for an erg event, its pieces (numbers,
-- reps, photos), its extra photos, and its test results. Only your own post, and never one someone
-- else made for you rowing in turns (that has Check your splits). It returns the paths of photos
-- the post no longer uses and nothing else points at, for the app to remove from storage.
--
-- The same limits as posting and Check your splits: no split faster than 0:50 per 500m, no more
-- than 100 km or a day, a rate between 0 and 99. Every photo must be in your own folder. An
-- interval piece's reps are stored only when every rep is there (their metres add up to the
-- piece's, or their times to its time within 0.1 s a rep). A post counts on the leaderboards only
-- while every piece has a monitor photo, as when posting.
--
-- Pieces keep their ids: those still there are updated in place, new ones inserted at a position
-- of 1000 or more then renumbered, so sessions_notify() (it runs when a post's first piece, at
-- position 0, is inserted) never sends the new-post alerts again. The day's daily_totals move by
-- the change in metres (the leaderboard columns only while the post is ranked and not private).
-- The test results are replaced, each checked as correct_turns_session() checks them, and
-- is_new_pb is worked out again against the rower's other posts. The selfie is never touched.

begin;

create or replace function edit_session(p_session uuid, p jsonb)
returns text[]
language plpgsql security definer set search_path = public as $$
declare
  s sessions%rowtype;
  v_uid uuid := auth.uid();
  v_folder text;
  v_profile profiles%rowtype;
  v_segments jsonb := coalesce(p -> 'segments', '[]'::jsonb);
  v_gallery jsonb := coalesce(p -> 'gallery_paths', '[]'::jsonb);
  v_results jsonb := coalesce(p -> 'results', '[]'::jsonb);
  seg jsonb;
  res jsonb;
  v_index int;
  v_count int;
  v_distance int;
  v_time bigint;
  v_total_distance int := 0;
  v_total_time bigint := 0;
  v_all_photographed boolean := true;
  v_ranked boolean;
  v_avg_rate numeric;
  v_old_ranked_m int;
  v_new_ranked_m int;
  v_old_paths text[];
  v_new_paths text[] := '{}';
  v_orphans text[];
  v_rep_times int[];
  v_rep_metres int[];
  v_rep_rates int[];
  v_screens text[];
  v_gender rower_gender;
  v_category rower_category;
  v_test record;
  v_pb boolean := false;
  v_earlier_count int;
  v_earlier_max_m int;
  v_earlier_min_ms bigint;
  v_ids uuid[] := '{}';
  v_lead uuid;
begin
  select * into s from sessions where id = p_session for update;
  if not found or v_uid is null or s.user_id is distinct from v_uid
     or (s.posted_by is not null and s.posted_by <> s.user_id) then
    raise exception 'You can only edit posts you made yourself.';
  end if;
  v_folder := v_uid::text || '/';
  select * into v_profile from profiles where id = s.user_id;

  -- MARK: Checked before anything is written

  if jsonb_typeof(v_segments) <> 'array' or jsonb_typeof(v_gallery) <> 'array' or jsonb_typeof(v_results) <> 'array' then
    raise exception 'That post can''t be read.';
  end if;
  v_count := jsonb_array_length(v_segments);
  if v_count < 1 or v_count > 20 then
    raise exception 'A post needs between 1 and 20 pieces.';
  end if;
  if jsonb_array_length(v_gallery) > 6 then
    raise exception 'A post can have up to 6 extra photos.';
  end if;
  if exists (select 1 from jsonb_array_elements_text(v_gallery) g where left(g, length(v_folder)) <> v_folder) then
    raise exception 'Those photos aren''t yours.';
  end if;

  for seg in select x from jsonb_array_elements(v_segments) x loop
    v_distance := (seg ->> 'distance_m')::int;
    v_time := (seg ->> 'time_ms')::bigint;
    if v_distance is null or v_time is null or v_distance <= 0 or v_time <= 0
       or v_time < v_distance::bigint * 100 or v_distance > 100000 or v_time > 86400000 then
      raise exception 'Those numbers can''t be right. Check the pieces.';
    end if;
    if coalesce((seg ->> 'rate')::numeric, 0) < 0 or coalesce((seg ->> 'rate')::numeric, 0) > 99 then
      raise exception 'A rate must be between 0 and 99.';
    end if;
    if (seg ->> 'label') not in ('warmup', 'main', 'cooldown', 'extra') then
      raise exception 'That piece''s label can''t be read.';
    end if;
    v_total_distance := v_total_distance + v_distance;
    v_total_time := v_total_time + v_time;

    -- Photos: only your own.
    if seg ->> 'monitor_photo_path' is null then
      v_all_photographed := false;
    elsif left(seg ->> 'monitor_photo_path', length(v_folder)) <> v_folder then
      raise exception 'Those photos aren''t yours.';
    end if;
    if jsonb_typeof(seg -> 'screen_photo_paths') = 'array' then
      if seg ->> 'monitor_photo_path' is null
         or exists (select 1 from jsonb_array_elements_text(seg -> 'screen_photo_paths') g
                    where left(g, length(v_folder)) <> v_folder) then
        raise exception 'Those photos aren''t yours.';
      end if;
    end if;

    -- Reps: all of them or none, each a real rep.
    v_rep_times := turns_int_array(seg -> 'rep_times_ms');
    v_rep_metres := turns_int_array(seg -> 'rep_distances_m');
    v_rep_rates := turns_int_array(seg -> 'rep_rates');
    if v_rep_times is not null or v_rep_metres is not null then
      if v_rep_times is null or v_rep_metres is null
         or cardinality(v_rep_times) < 1 or cardinality(v_rep_times) <> cardinality(v_rep_metres)
         or (v_rep_rates is not null and cardinality(v_rep_rates) <> cardinality(v_rep_times))
         or exists (select 1 from unnest(v_rep_times) t where t is null or t <= 0)
         or exists (select 1 from unnest(v_rep_metres) d where d is null or d <= 0)
         or exists (select 1 from unnest(v_rep_metres, v_rep_times) as e (d, t) where e.t::bigint < e.d::bigint * 100)
         or (v_rep_rates is not null and exists (select 1 from unnest(v_rep_rates) r where r is null or r < 0 or r > 99)) then
        raise exception 'Every rep needs a time and metres.';
      end if;
      if (select sum(d) from unnest(v_rep_metres) d) <> v_distance
         and abs((select sum(t::bigint) from unnest(v_rep_times) t) - v_time) > 100 * cardinality(v_rep_times) then
        raise exception 'The reps don''t add up to the piece. Add a photo of every rep, or leave the reps off.';
      end if;
    end if;

    if (seg ->> 'id') is null then raise exception 'That piece can''t be read.'; end if;
    if (seg ->> 'id')::uuid = any (v_ids) then raise exception 'That piece is there twice.'; end if;
    v_ids := v_ids || (seg ->> 'id')::uuid;
    -- A new piece's id mustn't be another post's.
    if exists (select 1 from segments g where g.id = (seg ->> 'id')::uuid and g.session_id <> p_session) then
      raise exception 'That piece can''t be saved.';
    end if;
    if coalesce((seg ->> 'is_lead')::boolean, false) then v_lead := (seg ->> 'id')::uuid; end if;
  end loop;

  if v_total_distance > 100000 or v_total_time > 86400000 then
    raise exception 'Those numbers can''t be right. Check the pieces.';
  end if;
  v_avg_rate := (p ->> 'avg_rate')::numeric;
  if v_avg_rate is not null and (v_avg_rate < 0 or v_avg_rate > 99) then
    raise exception 'A rate must be between 0 and 99.';
  end if;
  v_ranked := coalesce((p ->> 'is_ranked')::boolean, false) and v_all_photographed;

  -- Results: one per test, each one of these pieces or reps, meeting a test of the rower's club.
  if v_ranked then
    if (select count(*) from jsonb_array_elements(v_results))
       <> (select count(distinct x ->> 'distance_key') from jsonb_array_elements(v_results) x) then
      raise exception 'One result per test.';
    end if;
    for res in select x from jsonb_array_elements(v_results) x loop
      -- Cleared first: a select that finds nothing leaves the variable as it was.
      seg := null;
      select x into seg from jsonb_array_elements(v_segments) x where x ->> 'id' = res ->> 'segment_id';
      if seg is null then raise exception 'A result doesn''t belong to this post.'; end if;
      select * into v_test from ranking_tests(v_profile.club_id) t where t.key = res ->> 'distance_key';
      if not found then raise exception 'That result isn''t a test.'; end if;
      v_rep_times := turns_int_array(seg -> 'rep_times_ms');
      v_rep_metres := turns_int_array(seg -> 'rep_distances_m');
      if not (
           ((seg ->> 'distance_m')::int = (res ->> 'distance_m')::int and (seg ->> 'time_ms')::bigint = (res ->> 'time_ms')::bigint)
           or (v_rep_times is not null and exists (
               select 1 from unnest(v_rep_metres, v_rep_times) as e (d, t)
               where e.d = (res ->> 'distance_m')::int and e.t::bigint = (res ->> 'time_ms')::bigint)))
         or not (
           (v_test.distance_m is not null and (res ->> 'distance_m')::int = v_test.distance_m)
           or (v_test.duration_ms is not null
               and abs((res ->> 'time_ms')::bigint - v_test.duration_ms)
                   <= greatest(least(2000, v_test.duration_ms / 20), v_test.duration_ms / 100))) then
        raise exception 'A result doesn''t match the post''s pieces.';
      end if;
    end loop;
  end if;

  -- MARK: Photos the post stops using

  select coalesce(array_agg(distinct x), '{}') into v_old_paths from (
    select monitor_photo_path as x from segments where session_id = p_session and monitor_photo_path is not null
    union all select unnest(screen_photo_paths) from segments where session_id = p_session and screen_photo_paths is not null
    union all select path from session_photos where session_id = p_session) old;
  for seg in select x from jsonb_array_elements(v_segments) x loop
    if seg ->> 'monitor_photo_path' is not null then v_new_paths := v_new_paths || (seg ->> 'monitor_photo_path'); end if;
    if jsonb_typeof(seg -> 'screen_photo_paths') = 'array' then
      v_new_paths := v_new_paths || turns_text_array(seg -> 'screen_photo_paths');
    end if;
  end loop;
  v_new_paths := v_new_paths || coalesce(turns_text_array(v_gallery), '{}');

  -- MARK: Write

  -- The pieces: removed ones go (their results with them), kept ones are updated, new ones added.
  delete from segments where session_id = p_session and not (id = any (v_ids));
  update segments set is_lead = false, position = position + 1000 where session_id = p_session;
  v_index := 0;
  for seg in select x from jsonb_array_elements(v_segments) x loop
    v_rep_times := turns_int_array(seg -> 'rep_times_ms');
    v_rep_metres := turns_int_array(seg -> 'rep_distances_m');
    v_rep_rates := turns_int_array(seg -> 'rep_rates');
    v_screens := case when jsonb_typeof(seg -> 'screen_photo_paths') = 'array'
                      and jsonb_array_length(seg -> 'screen_photo_paths') > 0
                      then turns_text_array(seg -> 'screen_photo_paths') end;
    if exists (select 1 from segments where id = (seg ->> 'id')::uuid) then
      update segments set
        label = (seg ->> 'label')::segment_label,
        position = 1000 + v_index,
        distance_m = (seg ->> 'distance_m')::int,
        time_ms = (seg ->> 'time_ms')::bigint,
        split_ms = round((seg ->> 'time_ms')::bigint * 500.0 / (seg ->> 'distance_m')::int)::int,
        rate = round(coalesce((seg ->> 'rate')::numeric, 0), 1),
        monitor_photo_path = seg ->> 'monitor_photo_path',
        screen_photo_paths = v_screens,
        was_edited = coalesce((seg ->> 'was_edited')::boolean, false),
        rep_distance_m = (seg ->> 'rep_distance_m')::int,
        splits_500_ms = turns_int_array(seg -> 'splits_500_ms'),
        is_interval = coalesce((seg ->> 'is_interval')::boolean, false),
        rep_times_ms = v_rep_times,
        rep_distances_m = v_rep_metres,
        rep_rates = v_rep_rates
      where id = (seg ->> 'id')::uuid;
    else
      insert into segments (
        id, session_id, label, position, distance_m, time_ms, split_ms, rate, monitor_photo_path,
        screen_photo_paths, ocr_confidence, was_edited, is_lead, rep_distance_m, splits_500_ms,
        is_interval, rep_times_ms, rep_distances_m, rep_rates
      ) values (
        (seg ->> 'id')::uuid, p_session, (seg ->> 'label')::segment_label, 1000 + v_index,
        (seg ->> 'distance_m')::int, (seg ->> 'time_ms')::bigint,
        round((seg ->> 'time_ms')::bigint * 500.0 / (seg ->> 'distance_m')::int)::int,
        round(coalesce((seg ->> 'rate')::numeric, 0), 1), seg ->> 'monitor_photo_path', v_screens,
        least(greatest((seg ->> 'ocr_confidence')::numeric, 0), 1),
        coalesce((seg ->> 'was_edited')::boolean, false), false, (seg ->> 'rep_distance_m')::int,
        turns_int_array(seg -> 'splits_500_ms'), coalesce((seg ->> 'is_interval')::boolean, false),
        v_rep_times, v_rep_metres, v_rep_rates
      );
    end if;
    v_index := v_index + 1;
  end loop;
  update segments set position = position - 1000 where session_id = p_session;
  update segments set is_lead = true
    where id = coalesce(v_lead, (select id from segments where session_id = p_session order by position limit 1));

  -- The extra photos.
  delete from session_photos where session_id = p_session;
  insert into session_photos (session_id, position, path)
  select p_session, (g.ordinality - 1)::int, g.value
  from jsonb_array_elements_text(v_gallery) with ordinality as g (value, ordinality);

  -- The day's totals move by the change; the leaderboard ones only while the post counts there.
  v_old_ranked_m := case when coalesce(s.is_ranked, false) and not s.is_private then s.total_distance_m else 0 end;
  v_new_ranked_m := case when v_ranked and not s.is_private then v_total_distance else 0 end;
  update daily_totals set
    distance_m            = greatest(0, distance_m + v_total_distance - s.total_distance_m),
    erg_distance_m        = greatest(0, erg_distance_m + v_total_distance - s.total_distance_m),
    ranked_distance_m     = greatest(0, ranked_distance_m + v_new_ranked_m - v_old_ranked_m),
    ranked_erg_distance_m = greatest(0, ranked_erg_distance_m + v_new_ranked_m - v_old_ranked_m)
  where user_id = s.user_id and day = s.session_date;

  -- The results: replaced, with the rower's gender and category as they were when it was posted
  -- (as they are now if it had none). None without a gender, as when posting.
  select tr.gender_at_time, tr.category_at_time into v_gender, v_category
    from test_results tr where tr.session_id = p_session limit 1;
  v_gender := coalesce(v_gender, v_profile.gender);
  v_category := coalesce(v_category, v_profile.category);
  delete from test_results where session_id = p_session;
  if v_ranked and v_gender is not null and jsonb_array_length(v_results) > 0 then
    for res in select x from jsonb_array_elements(v_results) x loop
      select * into v_test from ranking_tests(v_profile.club_id) t where t.key = res ->> 'distance_key';
      select count(*), max(tr.distance_m), min(tr.time_ms)
        into v_earlier_count, v_earlier_max_m, v_earlier_min_ms
        from test_results tr
        where tr.user_id = s.user_id and tr.distance_key = res ->> 'distance_key' and tr.session_id <> p_session;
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
    select s.user_id, p_session, (x ->> 'segment_id')::uuid, x ->> 'distance_key',
           (x ->> 'distance_m')::int, (x ->> 'time_ms')::bigint,
           round((x ->> 'time_ms')::bigint * 500.0 / (x ->> 'distance_m')::int)::int,
           v_gender, v_category
    from jsonb_array_elements(v_results) x;
  end if;

  update sessions set
    caption          = nullif(btrim(p ->> 'caption'), ''),
    visibility       = coalesce((p ->> 'visibility')::post_visibility, visibility),
    zone             = coalesce(p ->> 'zone', zone),
    workout_label    = coalesce(nullif(p ->> 'workout_label', ''), workout_label),
    rpe              = (p ->> 'rpe')::numeric,
    erg_event_id     = (p ->> 'erg_event_id')::uuid,
    total_distance_m = v_total_distance,
    total_time_ms    = v_total_time,
    avg_split_ms     = round(v_total_time * 500.0 / v_total_distance)::int,
    avg_rate         = round(v_avg_rate, 1),
    photo_verified   = v_all_photographed,
    is_ranked        = v_ranked,
    is_new_pb        = v_pb
  where id = p_session;

  -- Photos nothing points at any more.
  select coalesce(array_agg(x), '{}') into v_orphans
  from unnest(v_old_paths) x
  where not (x = any (v_new_paths))
    and not exists (select 1 from segments g where g.monitor_photo_path = x)
    and not exists (select 1 from segments g where g.screen_photo_paths @> array[x])
    and not exists (select 1 from session_photos sp where sp.path = x);
  return v_orphans;
end $$;
revoke all on function edit_session(uuid, jsonb) from public, anon;
grant execute on function edit_session(uuid, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
