-- Entered bests on the test leaderboards (user, 2026-12-11; changes decision 64). Run once in the
-- Supabase SQL editor, staging first. Safe to run again.
--
-- A best typed in at sign-up or in Settings → Your bests (declared_bests) that is exactly one of
-- the standard tests (500m, 1k, 2k, 5k, 6k, 10k; 4, 30 or 60 minutes) now goes on that test's
-- leaderboard, marked "Entered" there. It is one fixed entry per best: editing the best changes it
-- in place. It is never a test result: it sets no PB, shows no progression and feeds nothing but
-- the leaderboards, which show whichever of a rower's entered best and photographed results is
-- better. A PB still needs a monitor photo.
--
-- entered_results mirrors declared_bests through triggers; nobody writes to it directly. Like
-- test_results it snapshots the rower's gender and category, and has no row while the profile
-- has no gender. Anyone who can see the rower can see it, as for test_results.

begin;

create table if not exists entered_results (
  id                uuid primary key default gen_random_uuid(),
  declared_best_id  uuid not null unique references declared_bests on delete cascade,
  user_id           uuid not null references profiles on delete cascade,
  distance_key      text not null,
  distance_m        int not null,
  time_ms           bigint not null,
  split_ms          int not null,
  gender_at_time    rower_gender not null,
  category_at_time  rower_category not null,
  set_at            timestamptz not null default now()
);
create index if not exists entered_results_board
  on entered_results (distance_key, gender_at_time, category_at_time, time_ms);
create index if not exists entered_results_user on entered_results (user_id);

alter table entered_results enable row level security;
drop policy if exists read_visible on entered_results;
create policy read_visible on entered_results for select to authenticated using (can_view_user(user_id));
revoke insert, update, delete on entered_results from anon, authenticated;

-- The standard test a best is, if any: an exact distance, or an exact time.
create or replace function entered_test_key(p_distance_m int, p_time_ms bigint)
returns text language sql immutable as $$
  select case
    when p_distance_m = 500 then '500m'
    when p_distance_m = 1000 then '1k'
    when p_distance_m = 2000 then '2k'
    when p_distance_m = 5000 then '5k'
    when p_distance_m = 6000 then '6k'
    when p_distance_m = 10000 then '10k'
    when p_time_ms = 240000 then '4min'
    when p_time_ms = 1800000 then '30min'
    when p_time_ms = 3600000 then '60min'
  end
$$;

-- Brings one best's leaderboard entry in line with the best and its rower's profile.
create or replace function sync_entered_result(p_best uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b declared_bests%rowtype;
  p profiles%rowtype;
  v_key text;
begin
  select * into b from declared_bests where id = p_best;
  if b.id is null then
    delete from entered_results where declared_best_id = p_best;
    return;
  end if;
  select * into p from profiles where id = b.user_id;
  v_key := entered_test_key(b.distance_m, b.time_ms);
  if v_key is null or p.id is null or p.gender is null or p.category is null then
    delete from entered_results where declared_best_id = p_best;
    return;
  end if;
  insert into entered_results (declared_best_id, user_id, distance_key, distance_m, time_ms, split_ms,
                               gender_at_time, category_at_time, set_at)
  values (b.id, b.user_id, v_key, b.distance_m, b.time_ms,
          round(b.time_ms * 500.0 / b.distance_m)::int, p.gender, p.category, b.created_at)
  on conflict (declared_best_id) do update set
    distance_key = excluded.distance_key, distance_m = excluded.distance_m,
    time_ms = excluded.time_ms, split_ms = excluded.split_ms,
    gender_at_time = excluded.gender_at_time, category_at_time = excluded.category_at_time;
end $$;
revoke all on function sync_entered_result(uuid) from public, anon, authenticated;

create or replace function declared_bests_sync_entered()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform sync_entered_result(new.id);
  return null;
end $$;
drop trigger if exists declared_bests_sync_entered on declared_bests;
create trigger declared_bests_sync_entered after insert or update on declared_bests
  for each row execute function declared_bests_sync_entered();
-- A deleted best takes its entry with it (on delete cascade).

-- Setting a gender (or changing level) brings the rower's entered bests onto the right board.
create or replace function profiles_sync_entered()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  b record;
begin
  for b in select id from declared_bests where user_id = new.id loop
    perform sync_entered_result(b.id);
  end loop;
  return null;
end $$;
drop trigger if exists profiles_sync_entered on profiles;
create trigger profiles_sync_entered after update of gender, category on profiles
  for each row when (old.gender is distinct from new.gender or old.category is distinct from new.category)
  execute function profiles_sync_entered();

-- The bests already entered.
do $$
declare
  b record;
begin
  for b in select id from declared_bests loop
    perform sync_entered_result(b.id);
  end loop;
end $$;

commit;

-- The API sees the new table straight away.
notify pgrst, 'reload schema';
