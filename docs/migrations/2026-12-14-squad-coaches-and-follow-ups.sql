-- Squad coaches and assigned follow-ups (coach web app usability pass, decision 125, spec section 9). Run once in
-- the Supabase SQL editor, staging first. Safe to run again.
--
-- The first data only the web app uses: the iPhone doesn't show squad coaches or assignments in this pass.
--
-- squad_coaches: which of the club's coaches look after a squad (Club → Squads → a squad → Coaches). The
--   "Coach: Me / <name>" filters on Needs you, Calendar, Rowers and the club overview read it.
-- follow_up_assignments: a Needs you item an owner or co-owner has handed to a coach ("Assign to…"). item_key is
--   the Needs you item's existing key. The assignee sees it at the top of their Needs you; it clears by hand, and
--   the web stops showing it once the item's cause is fixed (the row may stay until someone clears it).
--
-- Who may do what:
--   - Read: squad_coaches by everyone in the squad's club (a rower may see which coach runs their squad);
--     follow_up_assignments only by the club's coaches (is_coach) and its managers (owner or co-owner), not by other
--     members. No insert, update or delete policies: every write goes through the functions below.
--   - set_squad_coaches: the owner or a co-owner of the squad's club. Every id must be a coach (is_coach) in that
--     same club. Replaces the squad's coaches; an empty list clears them; repeated ids count once.
--   - assign_follow_up: the owner or a co-owner of the club, to a coach (is_coach) in that club. One coach per item:
--     assigning again replaces the earlier assignment.
--   - clear_follow_up: the owner, a co-owner, or the coach it is assigned to. Clearing an item nobody has is a no-op.

begin;

create table if not exists squad_coaches (
  squad_id uuid references squads(id) on delete cascade,
  coach_id uuid references profiles(id) on delete cascade,
  primary key (squad_id, coach_id)
);
create index if not exists squad_coaches_coach on squad_coaches (coach_id);

create table if not exists follow_up_assignments (
  club_id     uuid references clubs(id) on delete cascade,
  item_key    text not null,
  coach_id    uuid references profiles(id) on delete cascade,
  assigned_by uuid references profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (club_id, item_key)
);
create index if not exists follow_up_assignments_club_coach on follow_up_assignments (club_id, coach_id);

alter table squad_coaches enable row level security;
alter table follow_up_assignments enable row level security;

-- Squad coaches: everyone in the club reads them. Follow-ups: coaches and managers only. Writes go through the functions below.
drop policy if exists read_own_club on squad_coaches;
create policy read_own_club on squad_coaches for select to authenticated
  using (exists (
    select 1 from squads s
    where s.id = squad_id and s.club_id = (select p.club_id from profiles p where p.id = auth.uid())
  ));
drop policy if exists read_own_club on follow_up_assignments;
drop policy if exists read_coaches_and_managers on follow_up_assignments;
create policy read_coaches_and_managers on follow_up_assignments for select to authenticated
  using (
    is_club_manager(club_id, 'co_owner')
    or exists (select 1 from profiles p where p.id = auth.uid() and p.club_id = follow_up_assignments.club_id and p.is_coach)
  );

-- Replaces a squad's coaches. The club is the squad's own, never one the caller names.
create or replace function set_squad_coaches(p_squad_id uuid, p_coach_ids uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_ids  uuid[];
begin
  if auth.uid() is null then
    raise exception 'Sign in to choose squad coaches.';
  end if;
  select club_id into v_club from squads where id = p_squad_id;
  if v_club is null then
    raise exception 'That squad no longer exists.';
  end if;
  if not is_club_manager(v_club, 'co_owner') then
    raise exception 'Only the club''s owner or co-owners can choose squad coaches.';
  end if;

  -- Repeated ids count once; no list (or an empty one) clears the squad's coaches.
  select coalesce(array_agg(distinct c), '{}') into v_ids
    from unnest(coalesce(p_coach_ids, '{}')) as c
   where c is not null;

  if exists (
    select 1 from unnest(v_ids) as c
    where not exists (select 1 from profiles p where p.id = c and p.club_id = v_club and p.is_coach)
  ) then
    raise exception 'Squad coaches must be coaches in this club.';
  end if;

  delete from squad_coaches where squad_id = p_squad_id;
  insert into squad_coaches (squad_id, coach_id)
  select p_squad_id, c from unnest(v_ids) as c;
end $$;

revoke all on function set_squad_coaches(uuid, uuid[]) from public, anon;
grant execute on function set_squad_coaches(uuid, uuid[]) to authenticated;

-- Hands a Needs you item to a coach, replacing any earlier assignment of the same item.
create or replace function assign_follow_up(p_club_id uuid, p_item_key text, p_coach_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to assign a follow-up.';
  end if;
  if p_club_id is null or not is_club_manager(p_club_id, 'co_owner') then
    raise exception 'Only the club''s owner or co-owners can assign follow-ups.';
  end if;
  if p_item_key is null or btrim(p_item_key) = '' or char_length(p_item_key) > 200 then
    raise exception 'That item can''t be assigned.';
  end if;
  if p_coach_id is null
     or not exists (select 1 from profiles p where p.id = p_coach_id and p.club_id = p_club_id and p.is_coach) then
    raise exception 'Follow-ups can only go to a coach in this club.';
  end if;

  insert into follow_up_assignments (club_id, item_key, coach_id, assigned_by, assigned_at)
  values (p_club_id, p_item_key, p_coach_id, auth.uid(), now())
  on conflict (club_id, item_key) do update
    set coach_id = excluded.coach_id, assigned_by = excluded.assigned_by, assigned_at = excluded.assigned_at;
end $$;

revoke all on function assign_follow_up(uuid, text, uuid) from public, anon;
grant execute on function assign_follow_up(uuid, text, uuid) to authenticated;

-- Clears an assignment: the owner, a co-owner, or the coach it is assigned to. Nothing assigned: nothing to do.
create or replace function clear_follow_up(p_club_id uuid, p_item_key text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_coach uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to clear a follow-up.';
  end if;
  select coach_id into v_coach from follow_up_assignments
   where club_id = p_club_id and item_key = p_item_key
   for update;
  if not found then
    return;
  end if;
  if not is_club_manager(p_club_id, 'co_owner') and v_coach is distinct from auth.uid() then
    raise exception 'Only the club''s owner, co-owners or the coach it''s assigned to can clear this follow-up.';
  end if;
  delete from follow_up_assignments where club_id = p_club_id and item_key = p_item_key;
end $$;

revoke all on function clear_follow_up(uuid, text) from public, anon;
grant execute on function clear_follow_up(uuid, text) to authenticated;

commit;

-- The API sees the new tables and functions straight away.
notify pgrst, 'reload schema';
