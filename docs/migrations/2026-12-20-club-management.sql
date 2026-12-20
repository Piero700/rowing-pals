-- Club management on the web (decision 137): payments, races, safety, boats, committee. Run once in the Supabase SQL
-- editor, staging first, after 2026-12-16-photo-uploads.sql. Safe to run again.
-- Spec: docs/superpowers/specs/2026-12-20-club-management-design.md, "Database".
--
--   1. Who is who: admins (owner, co-owner, admin), coaches, and the safety officer (a committee role with duty safety).
--   2. Fees. The app never takes money: it records who has paid. Admins see and change every fee; a rower sees only
--      their own. Coaches see a race's entry fee, for the race page.
--   3. Races: entries, the closing date, the fee per seat, and travel (vehicles, seats, who can drive).
--   4. Safety: emergency contacts, medical notes (written only by the rower, read only by the rower, coaches and the
--      safety officer), British Rowing numbers, swim tests, capsize drills, launch drivers, the water flag, incidents.
--   5. Fleet: the club's boats and oars, damage reports, and the link from a crewed boat to the real one.
--   6. Committee and documents.
--   7. Alerts, and who may call what.
--
-- Every write goes through a security definer function below; reads go through row level security.

begin;

do $$
begin
  if not exists (select 1 from pg_proc where proname = 'practice_day_changed') then
    raise exception 'Run 2026-12-15-web-phase-3.sql first, then this file.';
  end if;
end $$;

-- MARK: - 1. Who is who

-- The club's committee. The safety officer is whoever has duty safety; the welfare officer duty welfare.
create table if not exists club_committee (
  id              uuid primary key default gen_random_uuid(),
  club_id         uuid not null references clubs on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 60),
  user_id         uuid references profiles on delete set null,
  shown_to_rowers boolean not null default false,
  duty            text check (duty is null or duty in ('welfare', 'safety')),
  position        int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists club_committee_club on club_committee (club_id, position);
create index if not exists club_committee_user on club_committee (user_id);

-- Whether the caller is an owner, co-owner or admin of the club.
create or replace function is_club_admin(p_club uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select is_club_manager(p_club, 'admin');
$$;

-- Whether the caller is the club's safety officer, while they are still in it.
create or replace function is_safety_officer(p_club uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from club_committee c join profiles p on p.id = c.user_id
    where c.club_id = p_club and c.duty = 'safety' and c.user_id = auth.uid() and p.club_id = p_club);
$$;

-- Coaches, admins and the safety officer read safety details and record tests.
create or replace function can_manage_safety(p_club uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_club is not null and (is_club_coach(p_club) or is_club_admin(p_club) or is_safety_officer(p_club));
$$;

-- The caller's club, or null.
create or replace function my_club_id()
returns uuid
language sql stable security definer set search_path = public as $$
  select club_id from profiles where id = auth.uid();
$$;

-- MARK: - 2. Fees

create table if not exists fees (
  id               uuid primary key default gen_random_uuid(),
  club_id          uuid not null references clubs on delete cascade,
  title            text not null check (char_length(btrim(title)) between 1 and 80),
  kind             text not null check (kind in ('group', 'signup', 'pick')),
  -- Who it's for: the whole club's rowers, some squads' rowers (fee_squads), or exactly some people (fee_people, a race's crews).
  -- People added by name (fee_people) are in it whatever the audience.
  audience         text not null default 'club' check (audience in ('club', 'squads', 'people')),
  -- Each, in pence. Null for a kit order, where each person owes what they pick.
  amount_pence     int check (amount_pence is null or amount_pence between 0 and 10000000),
  due_on           date,
  how_to_pay       text check (how_to_pay is null or char_length(how_to_pay) <= 1000),
  can_pay_in_parts boolean not null default false,
  places           int check (places is null or places between 1 and 10000),
  -- Sign up by, or for a kit order the day it closes.
  signup_by        date,
  closed_at        timestamptz,
  race_event_id    uuid references club_events on delete set null,
  created_by       uuid references profiles on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (kind = 'pick' or amount_pence is not null)
);
create index if not exists fees_club on fees (club_id, created_at desc);
create unique index if not exists fees_race on fees (race_event_id) where race_event_id is not null;

create table if not exists fee_squads (
  fee_id   uuid not null references fees on delete cascade,
  squad_id uuid not null references squads on delete cascade,
  primary key (fee_id, squad_id)
);
create index if not exists fee_squads_squad on fee_squads (squad_id);

create table if not exists fee_people (
  fee_id  uuid not null references fees on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  primary key (fee_id, user_id)
);
create index if not exists fee_people_user on fee_people (user_id);

create table if not exists fee_items (
  id          uuid primary key default gen_random_uuid(),
  fee_id      uuid not null references fees on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  price_pence int not null check (price_pence between 0 and 10000000),
  -- Empty for one size.
  sizes       text[] not null default '{}',
  position    int not null default 0
);
create index if not exists fee_items_fee on fee_items (fee_id, position);

create table if not exists fee_members (
  fee_id            uuid not null references fees on delete cascade,
  user_id           uuid not null references profiles on delete cascade,
  status            text not null default 'owed' check (status in ('owed', 'says_paid', 'part_paid', 'paid', 'waived', 'declined')),
  amount_due_pence  int not null default 0 check (amount_due_pence >= 0),
  amount_paid_pence int not null default 0 check (amount_paid_pence >= 0),
  paid_on           date,
  method            text check (method is null or char_length(method) <= 80),
  says_paid_at      timestamptz,
  says_paid_how     text check (says_paid_how is null or char_length(says_paid_how) <= 200),
  reminded_at       timestamptz,
  updated_by        uuid references profiles on delete set null,
  updated_at        timestamptz not null default now(),
  primary key (fee_id, user_id)
);
create index if not exists fee_members_user on fee_members (user_id);

create table if not exists fee_orders (
  fee_id   uuid not null references fees on delete cascade,
  user_id  uuid not null references profiles on delete cascade,
  item_id  uuid not null references fee_items on delete cascade,
  -- '' for an item with one size.
  size     text not null default '',
  quantity int not null check (quantity between 1 and 50),
  primary key (fee_id, user_id, item_id, size)
);
create index if not exists fee_orders_user on fee_orders (user_id);

-- Whether a person is in a fee's audience (not whether they have a row). Internal.
create or replace function fee_audience_has(p_fee uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from fees f join profiles p on p.id = p_user and p.club_id = f.club_id
    where f.id = p_fee and (
      exists (select 1 from fee_people fp where fp.fee_id = f.id and fp.user_id = p_user)
      or (p.is_rower and f.audience = 'club')
      or (p.is_rower and f.audience = 'squads' and exists (
            select 1 from fee_squads fs join squad_members sm on sm.squad_id = fs.squad_id
            where fs.fee_id = f.id and sm.user_id = p_user))));
$$;

-- Everyone in a fee's audience, for a group fee. Internal.
create or replace function fee_audience(p_fee uuid)
returns table (user_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id from fees f join profiles p on p.club_id = f.club_id
  where f.id = p_fee and fee_audience_has(f.id, p.id);
$$;

-- A group fee that isn't closed owes from everyone in its audience, newcomers too. Internal.
create or replace function sync_fee_members(p_fee uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into fee_members (fee_id, user_id, status, amount_due_pence)
  select f.id, a.user_id, 'owed', f.amount_pence
  from fees f cross join lateral fee_audience(f.id) a
  where f.id = p_fee and f.kind = 'group' and f.closed_at is null
  on conflict (fee_id, user_id) do nothing;
end $$;

-- Someone who joins the club or a squad is added to its open group fees. Internal.
create or replace function sync_member_fees(p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into fee_members (fee_id, user_id, status, amount_due_pence)
  select f.id, p_user, 'owed', f.amount_pence
  from fees f join profiles p on p.id = p_user and p.club_id = f.club_id
  where f.kind = 'group' and f.closed_at is null and fee_audience_has(f.id, p_user)
  on conflict (fee_id, user_id) do nothing;
end $$;

create or replace function fees_for_joiner()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform sync_member_fees(new.user_id);
  exception when others then
    -- A fee problem must never stop someone joining.
    raise warning 'fees for a joiner: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists fees_for_squad_joiner on squad_members;
create trigger fees_for_squad_joiner after insert on squad_members for each row execute function fees_for_joiner();

create or replace function fees_for_club_joiner()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.club_id is not null then
    begin
      perform sync_member_fees(new.id);
    exception when others then
      raise warning 'fees for a joiner: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
drop trigger if exists fees_for_club_joiner on profiles;
create trigger fees_for_club_joiner after update of club_id, is_rower on profiles
  for each row when (new.club_id is distinct from old.club_id or new.is_rower is distinct from old.is_rower)
  execute function fees_for_club_joiner();

-- Whether the caller may see a fee: its club's admins; coaches for a race's entry fee; a rower it's for, or who has a row.
create or replace function can_see_fee(p_fee uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from fees f where f.id = p_fee and (
      is_club_admin(f.club_id)
      or (f.race_event_id is not null and is_club_coach(f.club_id))
      or (f.club_id = my_club_id() and (fee_audience_has(f.id, auth.uid())
          or exists (select 1 from fee_members m where m.fee_id = f.id and m.user_id = auth.uid())))));
$$;

-- Whether the caller may see everyone's rows on a fee: admins, and coaches for a race's entry fee.
create or replace function can_see_fee_people(p_fee uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from fees f where f.id = p_fee
      and (is_club_admin(f.club_id) or (f.race_event_id is not null and is_club_coach(f.club_id))));
$$;

alter table fees enable row level security;
alter table fee_squads enable row level security;
alter table fee_people enable row level security;
alter table fee_items enable row level security;
alter table fee_members enable row level security;
alter table fee_orders enable row level security;
drop policy if exists read_admin_or_for_me on fees;
create policy read_admin_or_for_me on fees for select to authenticated using (can_see_fee(id));
drop policy if exists read_with_fee on fee_squads;
create policy read_with_fee on fee_squads for select to authenticated using (can_see_fee(fee_id));
drop policy if exists read_admin_or_own on fee_people;
create policy read_admin_or_own on fee_people for select to authenticated using (user_id = auth.uid() or can_see_fee_people(fee_id));
drop policy if exists read_with_fee on fee_items;
create policy read_with_fee on fee_items for select to authenticated using (can_see_fee(fee_id));
drop policy if exists read_admin_or_own on fee_members;
create policy read_admin_or_own on fee_members for select to authenticated using (user_id = auth.uid() or can_see_fee_people(fee_id));
drop policy if exists read_admin_or_own on fee_orders;
create policy read_admin_or_own on fee_orders for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from fees f where f.id = fee_id and is_club_admin(f.club_id)));

-- A fee for a rower's phone, once each (fee_new or fee_reminder). Internal.
create or replace function alert_fee(p_fee uuid, p_users uuid[], p_kind text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  begin
    insert into notifications (recipient_id, actor_id, kind, club_id, fee_id)
    select distinct u, auth.uid(), p_kind, f.club_id, f.id
    from fees f cross join unnest(coalesce(p_users, '{}')) u
    where f.id = p_fee and u <> auth.uid()
      and not exists (
        select 1 from blocks b
        where (b.blocker_id = u and b.blocked_id = auth.uid()) or (b.blocker_id = auth.uid() and b.blocked_id = u));
  exception when others then
    -- An alert problem must never stop the fee.
    raise warning 'fee alerts: %', sqlerrm;
  end;
end $$;

-- Makes or changes a fee. p_items for a kit order: [{"id": uuid or null, "name", "price_pence", "sizes": [..]}], in order;
-- they are fixed once anyone has ordered. p_squads empty is the whole club. The kind can't change once made. p_alert tells
-- the people it's for (a new fee only): a group fee those who owe, a sign-up or kit order those who can.
create or replace function save_fee(
  p_fee uuid, p_title text, p_kind text, p_amount_pence int, p_due_on date, p_how_to_pay text, p_can_pay_in_parts boolean,
  p_places int, p_signup_by date, p_squads uuid[], p_items jsonb, p_alert boolean
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
  v_old fees;
  v_id uuid := p_fee;
  v_squads uuid[];
  v_audience text;
  v_item jsonb;
  v_pos int := 0;
  v_keep uuid[] := '{}';
  v_item_id uuid;
  v_new_items jsonb;
  v_old_items jsonb;
begin
  if v_club is null or not is_club_admin(v_club) then raise exception 'Only your club''s admins can change fees.'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Say what the fee is for.'; end if;
  if p_kind is null or p_kind not in ('group', 'signup', 'pick') then raise exception 'Choose who pays.'; end if;
  if p_kind <> 'pick' and (p_amount_pence is null or p_amount_pence not between 0 and 10000000) then
    raise exception 'Enter the amount each.';
  end if;
  if p_places is not null and p_places not between 1 and 10000 then raise exception 'Places is a number from 1.'; end if;
  if char_length(coalesce(p_how_to_pay, '')) > 1000 then raise exception 'How to pay holds up to 1,000 characters.'; end if;
  if p_kind = 'pick' and jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'Add at least one item.'; end if;
  select coalesce(array_agg(id), '{}') into v_squads from squads where id = any(coalesce(p_squads, '{}')) and club_id = v_club;
  if cardinality(coalesce(p_squads, '{}')) > 0 and cardinality(v_squads) = 0 then raise exception 'Choose at least one squad.'; end if;

  if v_id is not null then
    select * into v_old from fees where id = v_id and club_id = v_club for update;
    if v_old.id is null then raise exception 'That fee no longer exists.'; end if;
    if v_old.kind <> p_kind then raise exception 'A fee''s kind can''t change. Make a new fee instead.'; end if;
  end if;
  v_audience := case when v_old.audience = 'people' then 'people' when cardinality(v_squads) > 0 then 'squads' else 'club' end;

  if v_id is null then
    insert into fees (club_id, title, kind, audience, amount_pence, due_on, how_to_pay, can_pay_in_parts, places, signup_by, created_by)
    values (v_club, btrim(p_title), p_kind, v_audience, case when p_kind = 'pick' then null else p_amount_pence end, p_due_on,
            nullif(btrim(coalesce(p_how_to_pay, '')), ''), coalesce(p_can_pay_in_parts, false),
            case when p_kind = 'signup' then p_places end, case when p_kind in ('signup', 'pick') then p_signup_by end, auth.uid())
    returning id into v_id;
  else
    update fees set title = btrim(p_title), audience = v_audience,
      amount_pence = case when p_kind = 'pick' then null else p_amount_pence end, due_on = p_due_on,
      how_to_pay = nullif(btrim(coalesce(p_how_to_pay, '')), ''), can_pay_in_parts = coalesce(p_can_pay_in_parts, false),
      places = case when p_kind = 'signup' then p_places end, signup_by = case when p_kind in ('signup', 'pick') then p_signup_by end,
      updated_at = now()
    where id = v_id;
    -- Those who haven't paid anything owe the new amount.
    if p_kind <> 'pick' then
      update fee_members set amount_due_pence = p_amount_pence, updated_at = now()
      where fee_id = v_id and status in ('owed', 'says_paid') and amount_paid_pence = 0;
      -- A race's fee: the race's fee per seat follows it, so the Entries tab's totals agree with Payments.
      update club_events set entry_fee_pence = p_amount_pence
      where id = (select race_event_id from fees where id = v_id) and entry_fee_pence is distinct from p_amount_pence;
    end if;
  end if;

  if v_audience <> 'people' then
    delete from fee_squads where fee_id = v_id;
    insert into fee_squads (fee_id, squad_id) select v_id, unnest(v_squads);
  end if;

  if p_kind = 'pick' then
    v_new_items := coalesce((select jsonb_agg(jsonb_build_object('name', btrim(x ->> 'name'), 'price', (x ->> 'price_pence')::int,
                     'sizes', coalesce(x -> 'sizes', '[]'::jsonb)) order by n) from jsonb_array_elements(p_items) with ordinality t(x, n)), '[]');
    v_old_items := coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'price', i.price_pence, 'sizes', to_jsonb(i.sizes))
                     order by i.position, i.id) from fee_items i where i.fee_id = v_id), '[]');
    if exists (select 1 from fee_orders o where o.fee_id = v_id) then
      if v_new_items <> v_old_items then raise exception 'Items and prices are fixed once someone has ordered.'; end if;
    else
      for v_item in select x from jsonb_array_elements(p_items) x loop
        if char_length(btrim(coalesce(v_item ->> 'name', ''))) not between 1 and 60 then raise exception 'Name every item.'; end if;
        if (v_item ->> 'price_pence') is null or (v_item ->> 'price_pence')::int not between 0 and 10000000 then
          raise exception 'Give every item a price.';
        end if;
        v_item_id := nullif(v_item ->> 'id', '')::uuid;
        update fee_items set name = btrim(v_item ->> 'name'), price_pence = (v_item ->> 'price_pence')::int,
          sizes = coalesce((select array_agg(btrim(s)) from jsonb_array_elements_text(coalesce(v_item -> 'sizes', '[]'::jsonb)) s
                            where btrim(s) <> ''), '{}'),
          position = v_pos
        where id = v_item_id and fee_id = v_id;
        if v_item_id is null or not found then
          insert into fee_items (fee_id, name, price_pence, sizes, position)
          values (v_id, btrim(v_item ->> 'name'), (v_item ->> 'price_pence')::int,
                  coalesce((select array_agg(btrim(s)) from jsonb_array_elements_text(coalesce(v_item -> 'sizes', '[]'::jsonb)) s
                            where btrim(s) <> ''), '{}'), v_pos)
          returning id into v_item_id;
        end if;
        v_keep := v_keep || v_item_id;
        v_pos := v_pos + 1;
      end loop;
      delete from fee_items where fee_id = v_id and not (id = any(v_keep));
    end if;
  end if;

  if p_kind = 'group' then
    -- Those no longer in it who owe and haven't paid anything go; anyone who has paid, or been waived, stays.
    delete from fee_members m where m.fee_id = v_id and m.status = 'owed' and m.amount_paid_pence = 0
      and not fee_audience_has(v_id, m.user_id);
    perform sync_fee_members(v_id);
  end if;

  if p_fee is null and coalesce(p_alert, false) then
    perform alert_fee(v_id, (select array_agg(a.user_id) from fee_audience(v_id) a), 'fee_new');
  end if;
  return v_id;
end $$;

-- A closed fee takes no new people, sign-ups or orders.
create or replace function close_fee(p_fee uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from fees f where f.id = p_fee and is_club_admin(f.club_id)) then
    raise exception 'Only your club''s admins can change fees.';
  end if;
  update fees set closed_at = coalesce(closed_at, now()), updated_at = now() where id = p_fee;
end $$;

-- Open again; a kit order's closing day must be moved too for rowers to change their orders.
create or replace function reopen_fee(p_fee uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from fees f where f.id = p_fee and is_club_admin(f.club_id)) then
    raise exception 'Only your club''s admins can change fees.';
  end if;
  update fees set closed_at = null, updated_at = now() where id = p_fee;
  perform sync_fee_members(p_fee);
end $$;

-- The treasurer's buttons. p_action:
--   'paid'      Mark paid: p_amount_pence is the total paid so far (null for all of it), with the day and how. Less than
--               is owed is Part paid.
--   'part_paid' Part paid: p_amount_pence (the total paid so far, less than is owed), the day and how.
--   'waived'    The club lets them off.
--   'confirm'   Says they've paid, checked: Paid in full, on the day they said, the way they said.
--   'not_yet'   Says they've paid, but it hasn't arrived: back to what it was.
--   'undo'      Back to owing all of it.
create or replace function set_fee_member(p_fee uuid, p_user uuid, p_action text, p_amount_pence int, p_paid_on date, p_method text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  m fee_members;
  v_amount int;
begin
  if not exists (select 1 from fees f where f.id = p_fee and is_club_admin(f.club_id)) then
    raise exception 'Only your club''s admins can mark payments.';
  end if;
  select * into m from fee_members where fee_id = p_fee and user_id = p_user for update;
  if m.fee_id is null then raise exception 'They aren''t on this fee.'; end if;
  if char_length(coalesce(p_method, '')) > 80 then raise exception 'How they paid holds up to 80 characters.'; end if;
  if p_action = 'paid' or p_action = 'part_paid' then
    v_amount := coalesce(p_amount_pence, case when p_action = 'paid' then m.amount_due_pence end);
    if v_amount is null or v_amount < 0 or v_amount > 10000000 then raise exception 'Enter the amount paid.'; end if;
    if p_action = 'part_paid' and (v_amount = 0 or v_amount >= m.amount_due_pence) then
      raise exception 'Part paid is less than they owe.';
    end if;
    update fee_members set amount_paid_pence = v_amount,
      status = case when v_amount >= amount_due_pence then 'paid' else 'part_paid' end,
      paid_on = coalesce(p_paid_on, current_date), method = nullif(btrim(coalesce(p_method, '')), ''),
      updated_by = auth.uid(), updated_at = now()
    where fee_id = p_fee and user_id = p_user;
  elsif p_action = 'waived' then
    update fee_members set status = 'waived', updated_by = auth.uid(), updated_at = now() where fee_id = p_fee and user_id = p_user;
  elsif p_action = 'confirm' then
    if m.status <> 'says_paid' then raise exception 'They haven''t said they''ve paid.'; end if;
    update fee_members set status = 'paid', amount_paid_pence = amount_due_pence,
      paid_on = coalesce(p_paid_on, (says_paid_at at time zone 'Europe/London')::date),
      method = coalesce(nullif(btrim(coalesce(p_method, '')), ''), says_paid_how), updated_by = auth.uid(), updated_at = now()
    where fee_id = p_fee and user_id = p_user;
  elsif p_action = 'not_yet' then
    if m.status <> 'says_paid' then raise exception 'They haven''t said they''ve paid.'; end if;
    update fee_members set status = case when amount_paid_pence > 0 then 'part_paid' else 'owed' end,
      says_paid_at = null, says_paid_how = null, updated_by = auth.uid(), updated_at = now()
    where fee_id = p_fee and user_id = p_user;
  elsif p_action = 'undo' then
    update fee_members set status = 'owed', amount_paid_pence = 0, paid_on = null, method = null, says_paid_at = null,
      says_paid_how = null, updated_by = auth.uid(), updated_at = now()
    where fee_id = p_fee and user_id = p_user;
  else
    raise exception 'Choose Mark paid, Part paid, Waived, Confirm, Not yet or Undo.';
  end if;
end $$;

-- Adds people by name (a coach who doesn't row, someone outside the squads): they owe it now, or for a kit order can order.
create or replace function add_fee_people(p_fee uuid, p_users uuid[])
returns int
language plpgsql security definer set search_path = public as $$
declare
  f fees;
  v_count int;
begin
  select * into f from fees where id = p_fee;
  if f.id is null or not is_club_admin(f.club_id) then raise exception 'Only your club''s admins can change fees.'; end if;
  insert into fee_people (fee_id, user_id)
  select p_fee, p.id from profiles p where p.id = any(coalesce(p_users, '{}')) and p.club_id = f.club_id
  on conflict do nothing;
  get diagnostics v_count = row_count;
  if f.kind in ('group', 'signup') then
    insert into fee_members (fee_id, user_id, status, amount_due_pence, updated_by)
    select p_fee, p.id, 'owed', f.amount_pence, auth.uid() from profiles p
    where p.id = any(coalesce(p_users, '{}')) and p.club_id = f.club_id
    on conflict (fee_id, user_id) do update set status = 'owed', amount_due_pence = excluded.amount_due_pence,
      updated_by = excluded.updated_by, updated_at = now()
      where fee_members.status = 'declined';
  end if;
  return v_count;
end $$;

-- Places taken on sign-up fees the caller can see (everyone who said yes), for "6 places left".
create or replace function fee_places_taken(p_fees uuid[])
returns table (fee_id uuid, taken int)
language sql stable security definer set search_path = public as $$
  select f.id, (select count(*)::int from fee_members m where m.fee_id = f.id and m.status <> 'declined')
  from fees f where f.id = any(coalesce(p_fees, '{}')) and can_see_fee(f.id);
$$;

-- A rower answers a sign-up: I want a place (true) or Not this time (false). They can change it until the sign-up day,
-- while they haven't paid anything.
create or replace function fee_answer(p_fee uuid, p_yes boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  f fees;
  m fee_members;
begin
  select * into f from fees where id = p_fee for update;
  if f.id is null or f.kind <> 'signup' or not fee_audience_has(p_fee, auth.uid()) then
    raise exception 'That sign-up isn''t for you.';
  end if;
  if f.closed_at is not null or (f.signup_by is not null and current_date > f.signup_by) then
    raise exception 'Sign-up has closed.';
  end if;
  select * into m from fee_members where fee_id = p_fee and user_id = auth.uid();
  if m.fee_id is not null and (m.amount_paid_pence > 0 or m.status in ('paid', 'part_paid', 'waived', 'says_paid')) then
    raise exception 'You''ve paid for your place: ask the treasurer to change it.';
  end if;
  if coalesce(p_yes, false) then
    if (m.fee_id is null or m.status = 'declined') and f.places is not null
       and (select count(*) from fee_members x where x.fee_id = p_fee and x.status <> 'declined') >= f.places then
      raise exception 'All the places have gone.';
    end if;
    insert into fee_members (fee_id, user_id, status, amount_due_pence, updated_by)
    values (p_fee, auth.uid(), 'owed', f.amount_pence, auth.uid())
    on conflict (fee_id, user_id) do update set status = 'owed', amount_due_pence = excluded.amount_due_pence,
      updated_by = excluded.updated_by, updated_at = now();
  else
    insert into fee_members (fee_id, user_id, status, amount_due_pence, updated_by)
    values (p_fee, auth.uid(), 'declined', 0, auth.uid())
    on conflict (fee_id, user_id) do update set status = 'declined', amount_due_pence = 0, reminded_at = null,
      updated_by = excluded.updated_by, updated_at = now();
  end if;
end $$;

-- A rower's I've paid, with how (bank transfer, cash to Jo). It shows as Says they've paid until the treasurer confirms.
create or replace function fee_says_paid(p_fee uuid, p_how text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  m fee_members;
begin
  select * into m from fee_members where fee_id = p_fee and user_id = auth.uid() for update;
  if m.fee_id is null or m.status = 'declined' then raise exception 'You don''t owe this one.'; end if;
  if m.status in ('paid', 'waived') then raise exception 'That''s already settled.'; end if;
  if char_length(coalesce(p_how, '')) > 200 then raise exception 'How you paid holds up to 200 characters.'; end if;
  update fee_members set status = 'says_paid', says_paid_at = now(), says_paid_how = nullif(btrim(coalesce(p_how, '')), ''),
    updated_by = auth.uid(), updated_at = now()
  where fee_id = p_fee and user_id = auth.uid();
end $$;

-- A rower's kit order: [{"item_id", "size", "quantity"}]. It replaces their last one, until the order closes; what they pick
-- is what they owe. An empty order takes them off it.
create or replace function save_fee_order(p_fee uuid, p_lines jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare
  f fees;
  m fee_members;
  v_line jsonb;
  v_item fee_items;
  v_size text;
  v_qty int;
  v_total int := 0;
begin
  select * into f from fees where id = p_fee;
  if f.id is null or f.kind <> 'pick' or not fee_audience_has(p_fee, auth.uid()) then
    raise exception 'That order isn''t for you.';
  end if;
  if f.closed_at is not null or (f.signup_by is not null and current_date > f.signup_by) then
    raise exception 'The order has closed.';
  end if;
  select * into m from fee_members where fee_id = p_fee and user_id = auth.uid() for update;
  if m.fee_id is not null and (m.amount_paid_pence > 0 or m.status in ('paid', 'part_paid', 'waived')) then
    raise exception 'You''ve paid for your order: ask the treasurer to change it.';
  end if;
  delete from fee_orders where fee_id = p_fee and user_id = auth.uid();
  for v_line in select x from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x loop
    select * into v_item from fee_items where id = nullif(v_line ->> 'item_id', '')::uuid and fee_id = p_fee;
    if v_item.id is null then raise exception 'One of those items isn''t on the order any more.'; end if;
    v_size := btrim(coalesce(v_line ->> 'size', ''));
    if cardinality(v_item.sizes) > 0 and not (v_size = any(v_item.sizes)) then raise exception 'Choose a size for %.', v_item.name; end if;
    if cardinality(v_item.sizes) = 0 then v_size := ''; end if;
    v_qty := coalesce((v_line ->> 'quantity')::int, 0);
    if v_qty = 0 then continue; end if;
    if v_qty not between 1 and 50 then raise exception 'Order 1 to 50 of each.'; end if;
    insert into fee_orders (fee_id, user_id, item_id, size, quantity) values (p_fee, auth.uid(), v_item.id, v_size, v_qty)
    on conflict (fee_id, user_id, item_id, size) do update set quantity = fee_orders.quantity + excluded.quantity;
    v_total := v_total + v_item.price_pence * v_qty;
  end loop;
  if not exists (select 1 from fee_orders where fee_id = p_fee and user_id = auth.uid()) then
    delete from fee_members where fee_id = p_fee and user_id = auth.uid();
    return 0;
  end if;
  insert into fee_members (fee_id, user_id, status, amount_due_pence, updated_by)
  values (p_fee, auth.uid(), 'owed', v_total, auth.uid())
  on conflict (fee_id, user_id) do update set status = 'owed', amount_due_pence = excluded.amount_due_pence,
    says_paid_at = null, says_paid_how = null, updated_by = excluded.updated_by, updated_at = now();
  return v_total;
end $$;

-- Remind: an alert to those who haven't paid (owed or part paid), all of them or the ones given. Returns how many.
create or replace function remind_fee(p_fee uuid, p_users uuid[])
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_users uuid[];
begin
  if not exists (select 1 from fees f where f.id = p_fee and is_club_admin(f.club_id)) then
    raise exception 'Only your club''s admins can send reminders.';
  end if;
  update fee_members set reminded_at = now()
  where fee_id = p_fee and status in ('owed', 'part_paid') and (p_users is null or user_id = any(p_users));
  select coalesce(array_agg(user_id), '{}') into v_users from fee_members
  where fee_id = p_fee and status in ('owed', 'part_paid') and (p_users is null or user_id = any(p_users));
  perform alert_fee(p_fee, v_users, 'fee_reminder');
  return cardinality(v_users);
end $$;

-- MARK: - 3. Races

alter table club_events add column if not exists entries_close_on date;
alter table club_events add column if not exists entry_fee_pence int;
alter table club_events drop constraint if exists club_events_entry_fee_check;
alter table club_events add constraint club_events_entry_fee_check check (entry_fee_pence is null or entry_fee_pence between 0 and 1000000);
alter table club_events add column if not exists travel_published_at timestamptz;

-- One per crew on the race's Boats tab: its category, and whether it has been entered on British Rowing's site.
create table if not exists race_entries (
  boat_id    uuid primary key references session_boats on delete cascade,
  event_id   uuid not null references club_events on delete cascade,
  category   text check (category is null or char_length(category) <= 40),
  entered_at timestamptz,
  entered_by uuid references profiles on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists race_entries_event on race_entries (event_id);

create table if not exists race_vehicles (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references club_events on delete cascade,
  kind        text not null check (kind in ('trailer', 'minibus', 'car')),
  label       text check (label is null or char_length(label) <= 60),
  driver_id   uuid references profiles on delete set null,
  -- Counting the driver.
  seats       int not null default 0 check (seats between 0 and 60),
  leaves_at   time,
  leaves_from text check (leaves_from is null or char_length(leaves_from) <= 80),
  load_at     timestamptz,
  note        text check (note is null or char_length(note) <= 400),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists race_vehicles_event on race_vehicles (event_id, position);

-- What a trailer carries: a crew's boat on the race, or anything in the fleet (oars).
create table if not exists race_vehicle_boats (
  id            uuid primary key default gen_random_uuid(),
  vehicle_id    uuid not null references race_vehicles on delete cascade,
  boat_id       uuid references session_boats on delete cascade,
  fleet_item_id uuid,
  check (boat_id is not null or fleet_item_id is not null)
);
create index if not exists race_vehicle_boats_vehicle on race_vehicle_boats (vehicle_id);

create table if not exists race_seats (
  vehicle_id uuid not null references race_vehicles on delete cascade,
  event_id   uuid not null references club_events on delete cascade,
  user_id    uuid not null references profiles on delete cascade,
  primary key (vehicle_id, user_id),
  unique (event_id, user_id)
);

create table if not exists race_drivers (
  event_id   uuid not null references club_events on delete cascade,
  user_id    uuid not null references profiles on delete cascade,
  drives     text not null check (drives in ('no', 'car')),
  seats      int check (seats is null or seats between 1 and 9),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- The caller organises the club's races: its coaches and admins.
create or replace function can_organise_races(p_club uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_club is not null and (is_club_coach(p_club) or is_club_admin(p_club));
$$;

-- Whether the caller is in a vehicle (driving or with a seat) and its race's travel is published. Internal to the read rules.
create or replace function in_my_published_vehicle(p_vehicle uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from race_vehicles v join club_events e on e.id = v.event_id
    where v.id = p_vehicle and e.travel_published_at is not null
      and (v.driver_id = auth.uid() or exists (select 1 from race_seats s where s.vehicle_id = v.id and s.user_id = auth.uid())));
$$;

alter table race_entries enable row level security;
alter table race_vehicles enable row level security;
alter table race_vehicle_boats enable row level security;
alter table race_seats enable row level security;
alter table race_drivers enable row level security;
drop policy if exists read_organisers on race_entries;
create policy read_organisers on race_entries for select to authenticated
  using (exists (select 1 from club_events e where e.id = event_id and can_organise_races(e.club_id)));
drop policy if exists read_organisers_or_published on race_vehicles;
create policy read_organisers_or_published on race_vehicles for select to authenticated
  using (exists (select 1 from club_events e where e.id = event_id and can_organise_races(e.club_id)) or in_my_published_vehicle(id));
drop policy if exists read_organisers on race_vehicle_boats;
create policy read_organisers on race_vehicle_boats for select to authenticated
  using (exists (select 1 from race_vehicles v join club_events e on e.id = v.event_id
                 where v.id = vehicle_id and can_organise_races(e.club_id)));
drop policy if exists read_organisers_or_published on race_seats;
create policy read_organisers_or_published on race_seats for select to authenticated
  using (exists (select 1 from club_events e where e.id = event_id and can_organise_races(e.club_id)) or in_my_published_vehicle(vehicle_id));
drop policy if exists read_organisers_or_own on race_drivers;
create policy read_organisers_or_own on race_drivers for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from club_events e where e.id = event_id and can_organise_races(e.club_id)));

-- A race the caller organises, or an error. Internal.
create or replace function organised_race(p_event uuid)
returns club_events
language plpgsql stable security definer set search_path = public as $$
declare
  e club_events;
begin
  select * into e from club_events where id = p_event;
  if e.id is null or e.kind <> 'race' then raise exception 'That race no longer exists.'; end if;
  if not can_organise_races(e.club_id) then raise exception 'Only your club''s coaches and admins can organise races.'; end if;
  return e;
end $$;

-- A crew on the race: its category, and Mark entered (true) or not (false).
create or replace function save_race_entry(p_boat uuid, p_category text, p_entered boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_event uuid;
begin
  select ws.event_id into v_event from session_boats b join water_sessions ws on ws.id = b.session_id where b.id = p_boat;
  if v_event is null then raise exception 'That crew isn''t on a race.'; end if;
  perform organised_race(v_event);
  if char_length(coalesce(p_category, '')) > 40 then raise exception 'A category holds up to 40 characters.'; end if;
  insert into race_entries as r (boat_id, event_id, category, entered_at, entered_by, updated_at)
  values (p_boat, v_event, nullif(btrim(coalesce(p_category, '')), ''),
          case when coalesce(p_entered, false) then now() end, case when coalesce(p_entered, false) then auth.uid() end, now())
  on conflict (boat_id) do update set category = excluded.category,
    entered_at = case when coalesce(p_entered, false) then coalesce(r.entered_at, now()) end,
    entered_by = case when coalesce(p_entered, false) then coalesce(r.entered_by, auth.uid()) end,
    updated_at = now();
end $$;

-- Entries close and the fee per seat, in pence.
create or replace function set_race_entries_meta(p_event uuid, p_entries_close_on date, p_entry_fee_pence int)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform organised_race(p_event);
  if p_entry_fee_pence is not null and p_entry_fee_pence not between 0 and 1000000 then raise exception 'Enter the fee per seat.'; end if;
  update club_events set entries_close_on = p_entries_close_on, entry_fee_pence = p_entry_fee_pence where id = p_event;
  -- The race's fee in Payments, while it is open, follows the fee per seat: those who haven't paid anything owe the new amount
  -- (as save_fee does), and anyone crewed later is added at it.
  if p_entry_fee_pence is not null then
    update fees set amount_pence = p_entry_fee_pence, updated_at = now()
    where race_event_id = p_event and closed_at is null and amount_pence is distinct from p_entry_fee_pence;
    update fee_members m set amount_due_pence = p_entry_fee_pence, updated_at = now()
    from fees f
    where f.id = m.fee_id and f.race_event_id = p_event and f.closed_at is null
      and m.status in ('owed', 'says_paid') and m.amount_paid_pence = 0;
  end if;
end $$;

-- Add entry fee to Payments: a fee for exactly the race's crews, coxes included, at the fee per seat. Again later, it adds
-- whoever has been crewed since. Admins only.
create or replace function add_race_fee(p_event uuid, p_title text, p_due_on date, p_how_to_pay text, p_alert boolean)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e club_events;
  v_id uuid;
  v_new uuid[];
begin
  select * into e from club_events where id = p_event;
  if e.id is null or e.kind <> 'race' then raise exception 'That race no longer exists.'; end if;
  if not is_club_admin(e.club_id) then raise exception 'Only your club''s admins can add fees.'; end if;
  if e.entry_fee_pence is null then raise exception 'Set the fee per seat first.'; end if;
  select id into v_id from fees where race_event_id = p_event;
  if v_id is null then
    insert into fees (club_id, title, kind, audience, amount_pence, due_on, how_to_pay, race_event_id, created_by)
    values (e.club_id, coalesce(nullif(btrim(coalesce(p_title, '')), ''), left(e.name || ' entry', 80)), 'group', 'people',
            e.entry_fee_pence, coalesce(p_due_on, e.entries_close_on), nullif(btrim(coalesce(p_how_to_pay, '')), ''), p_event, auth.uid())
    returning id into v_id;
  end if;
  select coalesce(array_agg(distinct s.user_id), '{}') into v_new
  from water_sessions ws join session_boats b on b.session_id = ws.id join session_boat_seats s on s.boat_id = b.id
  join profiles p on p.id = s.user_id and p.club_id = e.club_id
  where ws.event_id = p_event and not exists (select 1 from fee_people fp where fp.fee_id = v_id and fp.user_id = s.user_id);
  insert into fee_people (fee_id, user_id) select v_id, unnest(v_new) on conflict do nothing;
  insert into fee_members (fee_id, user_id, status, amount_due_pence)
  select v_id, unnest(v_new), 'owed', (select amount_pence from fees where id = v_id)
  on conflict (fee_id, user_id) do nothing;
  if coalesce(p_alert, false) then perform alert_fee(v_id, v_new, 'fee_new'); end if;
  return v_id;
end $$;

-- A trailer, minibus or car. p_boats: the race's crews' boats it carries; p_items: fleet items (oars). Returns its id.
create or replace function save_race_vehicle(
  p_vehicle uuid, p_event uuid, p_kind text, p_label text, p_driver uuid, p_seats int, p_leaves_at time, p_leaves_from text,
  p_load_at timestamptz, p_note text, p_boats uuid[], p_items uuid[]
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e club_events := organised_race(p_event);
  v_id uuid := p_vehicle;
begin
  if p_kind is null or p_kind not in ('trailer', 'minibus', 'car') then raise exception 'Choose a trailer, minibus or car.'; end if;
  if p_driver is not null and not exists (select 1 from profiles where id = p_driver and club_id = e.club_id) then
    raise exception 'The driver isn''t in your club.';
  end if;
  if coalesce(p_seats, 0) not between 0 and 60 then raise exception 'Seats is a number from 0 to 60.'; end if;
  if char_length(coalesce(p_label, '')) > 60 or char_length(coalesce(p_leaves_from, '')) > 80 or char_length(coalesce(p_note, '')) > 400 then
    raise exception 'That''s too long.';
  end if;
  if v_id is null then
    insert into race_vehicles (event_id, kind, label, driver_id, seats, leaves_at, leaves_from, load_at, note, position)
    values (p_event, p_kind, nullif(btrim(coalesce(p_label, '')), ''), p_driver, coalesce(p_seats, 0), p_leaves_at,
            nullif(btrim(coalesce(p_leaves_from, '')), ''), p_load_at, nullif(btrim(coalesce(p_note, '')), ''),
            coalesce((select max(position) + 1 from race_vehicles where event_id = p_event), 0))
    returning id into v_id;
  else
    update race_vehicles set kind = p_kind, label = nullif(btrim(coalesce(p_label, '')), ''), driver_id = p_driver,
      seats = coalesce(p_seats, 0), leaves_at = p_leaves_at, leaves_from = nullif(btrim(coalesce(p_leaves_from, '')), ''),
      load_at = p_load_at, note = nullif(btrim(coalesce(p_note, '')), '')
    where id = v_id and event_id = p_event;
    if not found then raise exception 'That vehicle no longer exists.'; end if;
  end if;
  -- The driver doesn't take a passenger's seat anywhere.
  if p_driver is not null then delete from race_seats where event_id = p_event and user_id = p_driver; end if;
  if (select count(*) from race_seats where vehicle_id = v_id) > greatest(coalesce(p_seats, 0) - case when p_driver is null then 0 else 1 end, 0) then
    raise exception 'More people are in it than it has seats.';
  end if;
  delete from race_vehicle_boats where vehicle_id = v_id;
  insert into race_vehicle_boats (vehicle_id, boat_id)
  select v_id, b.id from session_boats b join water_sessions ws on ws.id = b.session_id
  where b.id = any(coalesce(p_boats, '{}')) and ws.event_id = p_event;
  insert into race_vehicle_boats (vehicle_id, fleet_item_id)
  select v_id, f.id from fleet_items f where f.id = any(coalesce(p_items, '{}')) and f.club_id = e.club_id;
  return v_id;
end $$;

create or replace function delete_race_vehicle(p_vehicle uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_event uuid := (select event_id from race_vehicles where id = p_vehicle);
begin
  if v_event is null then raise exception 'That vehicle no longer exists.'; end if;
  perform organised_race(v_event);
  delete from race_vehicles where id = p_vehicle;
end $$;

-- Puts someone in a vehicle (moving them from any other), or with p_vehicle null back to No seat yet.
create or replace function set_race_seat(p_event uuid, p_user uuid, p_vehicle uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  e club_events := organised_race(p_event);
  v race_vehicles;
begin
  if p_vehicle is null then
    delete from race_seats where event_id = p_event and user_id = p_user;
    return;
  end if;
  select * into v from race_vehicles where id = p_vehicle and event_id = p_event for update;
  if v.id is null then raise exception 'That vehicle no longer exists.'; end if;
  if not exists (select 1 from profiles where id = p_user and club_id = e.club_id) then raise exception 'They aren''t in your club.'; end if;
  if exists (select 1 from race_vehicles x where x.event_id = p_event and x.driver_id = p_user) then
    raise exception 'They''re driving.';
  end if;
  if (select count(*) from race_seats s where s.vehicle_id = p_vehicle and s.user_id <> p_user)
     >= v.seats - (case when v.driver_id is null then 0 else 1 end) then
    raise exception 'It''s full.';
  end if;
  delete from race_seats where event_id = p_event and user_id = p_user;
  insert into race_seats (vehicle_id, event_id, user_id) values (p_vehicle, p_event, p_user);
end $$;

-- Publish travel: each rower in a vehicle sees their own line, and is told. Again later, it tells them again. Returns how many.
create or replace function publish_race_travel(p_event uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  e club_events := organised_race(p_event);
  v_count int := 0;
begin
  update club_events set travel_published_at = now() where id = p_event;
  begin
    insert into notifications (recipient_id, actor_id, kind, club_id, event_id)
    select distinct u.user_id, auth.uid(), 'race_travel', e.club_id, p_event
    from (select s.user_id from race_seats s where s.event_id = p_event
          union select v.driver_id from race_vehicles v where v.event_id = p_event and v.driver_id is not null) u
    where u.user_id <> auth.uid()
      and not exists (
        select 1 from blocks b
        where (b.blocker_id = u.user_id and b.blocked_id = auth.uid()) or (b.blocker_id = auth.uid() and b.blocked_id = u.user_id));
    get diagnostics v_count = row_count;
  exception when others then
    raise warning 'travel alerts: %', sqlerrm;
  end;
  return v_count;
end $$;

-- A rower's I can drive: 'no', or 'car' with how many seats (counting themselves).
create or replace function race_driver_answer(p_event uuid, p_drives text, p_seats int)
returns void
language plpgsql security definer set search_path = public as $$
declare
  e club_events;
begin
  select * into e from club_events where id = p_event;
  if e.id is null or e.kind <> 'race' or e.club_id is distinct from my_club_id() then raise exception 'That race isn''t for you.'; end if;
  if current_date > e.last_day then raise exception 'That race is over.'; end if;
  if p_drives is null or p_drives not in ('no', 'car') then raise exception 'Answer No or Car.'; end if;
  if p_drives = 'car' and (p_seats is null or p_seats not between 1 and 9) then raise exception 'Say how many seats, 1 to 9.'; end if;
  insert into race_drivers (event_id, user_id, drives, seats, updated_at)
  values (p_event, auth.uid(), p_drives, case when p_drives = 'car' then p_seats end, now())
  on conflict (event_id, user_id) do update set drives = excluded.drives, seats = excluded.seats, updated_at = now();
end $$;

-- MARK: - 4. Safety

create table if not exists athlete_safety (
  user_id            uuid primary key references profiles on delete cascade,
  emergency_name     text check (emergency_name is null or char_length(emergency_name) <= 80),
  emergency_phone    text check (emergency_phone is null or char_length(emergency_phone) <= 40),
  emergency_relation text check (emergency_relation is null or char_length(emergency_relation) <= 40),
  -- Written only by the rower; read only by them, their club's coaches and its safety officer (safety_details()).
  medical_notes      text check (medical_notes is null or char_length(medical_notes) <= 1000),
  medical_updated_at timestamptz,
  br_number          text check (br_number is null or char_length(br_number) <= 20),
  swim_test_on       date,
  capsize_drill_on   date,
  launch_driver      boolean not null default false,
  car_driver         boolean not null default false,
  updated_at         timestamptz not null default now()
);

alter table athlete_safety enable row level security;
-- Everything but the medical notes: the rower's own row, and their club's coaches, admins and safety officer.
drop policy if exists read_own_or_safety on athlete_safety;
create policy read_own_or_safety on athlete_safety for select to authenticated
  using (user_id = auth.uid() or can_manage_safety((select p.club_id from profiles p where p.id = user_id)));
-- Medical notes are never read from the table, only through safety_details().
revoke all on athlete_safety from anon, authenticated;
grant select (user_id, emergency_name, emergency_phone, emergency_relation, medical_updated_at, br_number, swim_test_on,
              capsize_drill_on, launch_driver, car_driver, updated_at) on athlete_safety to authenticated;

-- Safety details for the people given (null: everyone in the caller's club they may see). A rower sees only their own;
-- coaches, admins and the safety officer their club's. Medical notes are blank unless the caller is the rower, one of
-- their club's coaches or its safety officer.
-- Medical notes come back only when p_with_medical is asked for (one rower's page), never in a list (the Rowers table, Needs doing),
-- so a coach's browser holds them only when one is read. A rower always gets their own.
drop function if exists safety_details(uuid[]);
create or replace function safety_details(p_users uuid[], p_with_medical boolean default false)
returns table (user_id uuid, emergency_name text, emergency_phone text, emergency_relation text, medical_notes text,
               medical_updated_at timestamptz, br_number text, swim_test_on date, capsize_drill_on date, launch_driver boolean,
               car_driver boolean, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, s.emergency_name, s.emergency_phone, s.emergency_relation,
    case when p.id = auth.uid() or (coalesce(p_with_medical, false) and (is_club_coach(p.club_id) or is_safety_officer(p.club_id)))
      then s.medical_notes end,
    case when p.id = auth.uid() or (coalesce(p_with_medical, false) and (is_club_coach(p.club_id) or is_safety_officer(p.club_id)))
      then s.medical_updated_at end,
    s.br_number, s.swim_test_on, s.capsize_drill_on, coalesce(s.launch_driver, false), coalesce(s.car_driver, false), s.updated_at
  from profiles p
  left join athlete_safety s on s.user_id = p.id
  where (p_users is null and p.club_id = my_club_id() or p.id = any(coalesce(p_users, '{}')))
    and (p.id = auth.uid() or (p.club_id is not null and can_manage_safety(p.club_id)));
$$;

-- The rower's own details. Only the keys given change; null or '' clears one. Keys: emergency_name, emergency_phone,
-- emergency_relation, medical_notes, br_number, car_driver.
create or replace function save_my_safety(p_details jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  d jsonb := coalesce(p_details, '{}'::jsonb);
  s athlete_safety;
  v text;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into athlete_safety (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select * into s from athlete_safety where user_id = auth.uid() for update;
  if d ? 'emergency_name' then s.emergency_name := nullif(btrim(coalesce(d ->> 'emergency_name', '')), ''); end if;
  if d ? 'emergency_phone' then s.emergency_phone := nullif(btrim(coalesce(d ->> 'emergency_phone', '')), ''); end if;
  if d ? 'emergency_relation' then s.emergency_relation := nullif(btrim(coalesce(d ->> 'emergency_relation', '')), ''); end if;
  if d ? 'br_number' then s.br_number := nullif(upper(btrim(coalesce(d ->> 'br_number', ''))), ''); end if;
  if d ? 'car_driver' then s.car_driver := coalesce((d ->> 'car_driver')::boolean, false); end if;
  if d ? 'medical_notes' then
    v := nullif(btrim(coalesce(d ->> 'medical_notes', '')), '');
    if v is distinct from s.medical_notes then
      s.medical_notes := v;
      s.medical_updated_at := case when v is null then null else now() end;
    end if;
  end if;
  if char_length(coalesce(s.emergency_name, '')) > 80 or char_length(coalesce(s.emergency_phone, '')) > 40
     or char_length(coalesce(s.emergency_relation, '')) > 40 then
    raise exception 'That''s too long.';
  end if;
  if char_length(coalesce(s.medical_notes, '')) > 1000 then raise exception 'Medical notes hold up to 1,000 characters.'; end if;
  if char_length(coalesce(s.br_number, '')) > 20 then raise exception 'A British Rowing number is up to 20 characters.'; end if;
  update athlete_safety set emergency_name = s.emergency_name, emergency_phone = s.emergency_phone,
    emergency_relation = s.emergency_relation, medical_notes = s.medical_notes, medical_updated_at = s.medical_updated_at,
    br_number = s.br_number, car_driver = s.car_driver, updated_at = now()
  where user_id = auth.uid();
end $$;

-- Record a swim test or capsize drill ('swim' or 'capsize') for many rowers at once, on a day (null clears it). Returns how many.
create or replace function record_safety_test(p_users uuid[], p_test text, p_on date)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
  v_users uuid[];
begin
  if not can_manage_safety(v_club) then raise exception 'Only your club''s coaches, admins and safety officer can record tests.'; end if;
  if p_test is null or p_test not in ('swim', 'capsize') then raise exception 'Choose a swim test or capsize drill.'; end if;
  if p_on > current_date + 1 then raise exception 'That day hasn''t happened yet.'; end if;
  select coalesce(array_agg(id), '{}') into v_users from profiles where id = any(coalesce(p_users, '{}')) and club_id = v_club;
  insert into athlete_safety (user_id) select unnest(v_users) on conflict (user_id) do nothing;
  update athlete_safety set
    swim_test_on = case when p_test = 'swim' then p_on else swim_test_on end,
    capsize_drill_on = case when p_test = 'capsize' then p_on else capsize_drill_on end,
    updated_at = now()
  where user_id = any(v_users);
  return cardinality(v_users);
end $$;

-- Whether someone may drive the launch.
create or replace function set_safety_launch_driver(p_user uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
begin
  if not can_manage_safety(v_club) then raise exception 'Only your club''s coaches, admins and safety officer can change this.'; end if;
  if not exists (select 1 from profiles where id = p_user and club_id = v_club) then raise exception 'They aren''t in your club.'; end if;
  insert into athlete_safety (user_id, launch_driver) values (p_user, coalesce(p_on, false))
  on conflict (user_id) do update set launch_driver = excluded.launch_driver, updated_at = now();
end $$;

-- What each category needs. A club with no row has the defaults (everything, British Rowing number only for seniors).
create table if not exists club_safety_rules (
  club_id             uuid not null references clubs on delete cascade,
  category            text not null check (category in ('novice', 'senior')),
  needs_swim_test     boolean not null default true,
  needs_capsize_drill boolean not null default true,
  needs_contact       boolean not null default true,
  needs_br_to_race    boolean not null default true,
  needs_launch_driver boolean not null default true,
  updated_at          timestamptz not null default now(),
  primary key (club_id, category)
);
alter table club_safety_rules enable row level security;
drop policy if exists read_own_club on club_safety_rules;
create policy read_own_club on club_safety_rules for select to authenticated using (club_id = my_club_id());

create or replace function default_safety_rules(p_club uuid)
returns void
language sql security definer set search_path = public as $$
  insert into club_safety_rules (club_id, category, needs_br_to_race)
  values (p_club, 'novice', false), (p_club, 'senior', true)
  on conflict (club_id, category) do nothing;
$$;
create or replace function clubs_default_safety_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform default_safety_rules(new.id);
  return null;
end $$;
drop trigger if exists clubs_default_safety_rules on clubs;
create trigger clubs_default_safety_rules after insert on clubs for each row execute function clubs_default_safety_rules();
do $$ begin perform default_safety_rules(id) from clubs; end $$;

create or replace function save_safety_rules(
  p_category text, p_needs_swim_test boolean, p_needs_capsize_drill boolean, p_needs_contact boolean, p_needs_br_to_race boolean,
  p_needs_launch_driver boolean
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
begin
  if not can_manage_safety(v_club) then raise exception 'Only your club''s coaches, admins and safety officer can change this.'; end if;
  if p_category is null or p_category not in ('novice', 'senior') then raise exception 'Choose novice or senior.'; end if;
  insert into club_safety_rules (club_id, category, needs_swim_test, needs_capsize_drill, needs_contact, needs_br_to_race,
                                 needs_launch_driver, updated_at)
  values (v_club, p_category, coalesce(p_needs_swim_test, false), coalesce(p_needs_capsize_drill, false),
          coalesce(p_needs_contact, false), coalesce(p_needs_br_to_race, false), coalesce(p_needs_launch_driver, false), now())
  on conflict (club_id, category) do update set needs_swim_test = excluded.needs_swim_test,
    needs_capsize_drill = excluded.needs_capsize_drill, needs_contact = excluded.needs_contact,
    needs_br_to_race = excluded.needs_br_to_race, needs_launch_driver = excluded.needs_launch_driver, updated_at = now();
end $$;

-- The water flag, read by everyone (clubs is readable by all).
alter table clubs add column if not exists water_flag text;
alter table clubs drop constraint if exists clubs_water_flag_check;
alter table clubs add constraint clubs_water_flag_check check (water_flag is null or water_flag in ('green', 'amber', 'red'));
alter table clubs add column if not exists water_note text;
alter table clubs drop constraint if exists clubs_water_note_check;
alter table clubs add constraint clubs_water_note_check check (water_note is null or char_length(water_note) <= 120);
alter table clubs add column if not exists water_set_at timestamptz;
-- No foreign key to profiles: a second link between clubs and profiles makes PostgREST's `profiles → clubs(name)`
-- embed ambiguous (PGRST201) and breaks signing in on the web and the iPhone app. set_water_flag writes auth.uid() only.
alter table clubs add column if not exists water_set_by uuid;
alter table clubs drop constraint if exists clubs_water_set_by_fkey;

-- Green, amber or red with a short note ("crews of 8 and 4 only"); null takes the flag down.
create or replace function set_water_flag(p_flag text, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
begin
  if not can_manage_safety(v_club) then raise exception 'Only your club''s coaches, admins and safety officer can set the water flag.'; end if;
  if p_flag is not null and p_flag not in ('green', 'amber', 'red') then raise exception 'Choose green, amber or red.'; end if;
  if char_length(coalesce(p_note, '')) > 120 then raise exception 'The note holds up to 120 characters.'; end if;
  update clubs set water_flag = p_flag, water_note = case when p_flag is null then null else nullif(btrim(coalesce(p_note, '')), '') end,
    water_set_at = now(), water_set_by = auth.uid()
  where id = v_club;
end $$;

-- No foreign key to profiles, for the same reason (practices ↔ profiles embeds). set_launch_driver checks the person.
alter table practices add column if not exists launch_driver_id uuid;
alter table practices drop constraint if exists practices_launch_driver_id_fkey;

-- Who drives the launch for an outing; null for nobody yet.
create or replace function set_launch_driver(p_practice uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := (select club_id from practices where id = p_practice);
begin
  if v_club is null then raise exception 'That session isn''t on any more.'; end if;
  if not can_manage_safety(v_club) then raise exception 'Only your club''s coaches, admins and safety officer can pick a launch driver.'; end if;
  if p_user is not null and not exists (select 1 from profiles where id = p_user and club_id = v_club) then
    raise exception 'They aren''t in your club.';
  end if;
  update practices set launch_driver_id = p_user where id = p_practice;
end $$;

create table if not exists incident_reports (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs on delete cascade,
  practice_id uuid references practices on delete set null,
  happened_at timestamptz not null,
  what        text not null check (char_length(btrim(what)) between 1 and 4000),
  reported_by uuid references profiles on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists incident_reports_club on incident_reports (club_id, happened_at desc);
alter table incident_reports enable row level security;
-- The safety officer and admins; and whoever wrote it.
drop policy if exists read_safety_officer_admins on incident_reports;
create policy read_safety_officer_admins on incident_reports for select to authenticated
  using (reported_by = auth.uid() or is_safety_officer(club_id) or is_club_admin(club_id));

-- Report an incident, from a session page or Club › Safety. Coaches, admins and the safety officer.
create or replace function report_incident(p_practice uuid, p_happened_at timestamptz, p_what text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
  v_id uuid;
begin
  if not can_manage_safety(v_club) then raise exception 'Only your club''s coaches, admins and safety officer can report incidents.'; end if;
  if char_length(btrim(coalesce(p_what, ''))) not between 1 and 4000 then raise exception 'Say what happened.'; end if;
  if p_happened_at is null or p_happened_at > now() + interval '1 hour' then raise exception 'Say when it happened.'; end if;
  insert into incident_reports (club_id, practice_id, happened_at, what, reported_by)
  values (v_club, (select id from practices where id = p_practice and club_id = v_club), p_happened_at, btrim(p_what), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- MARK: - 5. Fleet

create table if not exists fleet_items (
  id             uuid primary key default gen_random_uuid(),
  club_id        uuid not null references clubs on delete cascade,
  kind           text not null check (kind in ('boat', 'oars')),
  name           text not null check (char_length(btrim(name)) between 1 and 60),
  -- 8+, 4x, or for oars "8 + 1 spare".
  boat_type      text check (boat_type is null or char_length(boat_type) <= 30),
  make           text check (make is null or char_length(make) <= 40),
  crew_weight    text check (crew_weight is null or char_length(crew_weight) <= 30),
  condition      text not null default 'ok' check (condition in ('ok', 'attention', 'out')),
  condition_note text check (condition_note is null or char_length(condition_note) <= 200),
  out_since      timestamptz,
  position       int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists fleet_items_club on fleet_items (club_id, position);

alter table race_vehicle_boats drop constraint if exists race_vehicle_boats_fleet_item_id_fkey;
alter table race_vehicle_boats add constraint race_vehicle_boats_fleet_item_id_fkey
  foreign key (fleet_item_id) references fleet_items on delete cascade;

-- The real boat a crew rows in.
alter table session_boats add column if not exists fleet_item_id uuid references fleet_items on delete set null;
alter table saved_boats add column if not exists fleet_item_id uuid references fleet_items on delete set null;
create index if not exists session_boats_fleet_item on session_boats (fleet_item_id) where fleet_item_id is not null;

create table if not exists damage_reports (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references clubs on delete cascade,
  item_id     uuid not null references fleet_items on delete cascade,
  reported_by uuid references profiles on delete set null,
  what        text not null check (char_length(btrim(what)) between 1 and 1000),
  -- In the damage bucket, in the reporter's own folder: <user id>/<file>.
  photo_path  text check (photo_path is null or char_length(photo_path) <= 300),
  practice_id uuid references practices on delete set null,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolution  text check (resolution is null or resolution in ('fixed', 'out')),
  resolved_by uuid references profiles on delete set null
);
create index if not exists damage_reports_club on damage_reports (club_id, created_at desc);
create index if not exists damage_reports_item on damage_reports (item_id);

alter table fleet_items enable row level security;
alter table damage_reports enable row level security;
-- Every member sees the fleet (to report damage).
drop policy if exists read_own_club on fleet_items;
create policy read_own_club on fleet_items for select to authenticated using (club_id = my_club_id());
-- Coaches and admins see every report; a member their own.
drop policy if exists read_organisers_or_own on damage_reports;
create policy read_organisers_or_own on damage_reports for select to authenticated
  using (reported_by = auth.uid() or can_organise_races(club_id));

-- A crew can't be put in a boat that's out of action, or another club's; a boat added from a saved crew brings its link.
create or replace function session_boats_fleet_item()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := (select club_id from water_sessions where id = new.session_id);
begin
  if tg_op = 'INSERT' and new.fleet_item_id is null and new.saved_boat_id is not null then
    new.fleet_item_id := (select s.fleet_item_id from saved_boats s join fleet_items f on f.id = s.fleet_item_id
                          where s.id = new.saved_boat_id and f.condition <> 'out' and f.club_id = v_club);
  elsif new.fleet_item_id is not null and (tg_op = 'INSERT' or new.fleet_item_id is distinct from old.fleet_item_id) then
    if not exists (select 1 from fleet_items f where f.id = new.fleet_item_id and f.club_id = v_club and f.kind = 'boat') then
      raise exception 'That boat isn''t in your club''s fleet.';
    end if;
    if exists (select 1 from fleet_items f where f.id = new.fleet_item_id and f.condition = 'out') then
      raise exception 'That boat is out of action.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists session_boats_fleet_item on session_boats;
create trigger session_boats_fleet_item before insert or update of fleet_item_id on session_boats
  for each row execute function session_boats_fleet_item();

-- Which real boat a crewed boat is (null for none). A boat from a saved crew changes the saved crew's too.
create or replace function set_boat_fleet_item(p_boat uuid, p_item uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid;
  v_saved uuid;
begin
  select ws.club_id, b.saved_boat_id into v_club, v_saved
  from session_boats b join water_sessions ws on ws.id = b.session_id where b.id = p_boat;
  if v_club is null then raise exception 'That boat no longer exists.'; end if;
  if not is_club_coach(v_club) then raise exception 'Only your club''s coaches can crew boats.'; end if;
  update session_boats set fleet_item_id = p_item where id = p_boat;
  if v_saved is not null then update saved_boats set fleet_item_id = p_item where id = v_saved; end if;
end $$;

create or replace function set_saved_boat_fleet_item(p_saved uuid, p_item uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := (select club_id from saved_boats where id = p_saved);
begin
  if v_club is null then raise exception 'That saved boat no longer exists.'; end if;
  if not is_club_coach(v_club) then raise exception 'Only your club''s coaches can crew boats.'; end if;
  if p_item is not null and not exists (select 1 from fleet_items f where f.id = p_item and f.club_id = v_club and f.kind = 'boat') then
    raise exception 'That boat isn''t in your club''s fleet.';
  end if;
  if exists (select 1 from fleet_items f where f.id = p_item and f.condition = 'out') then raise exception 'That boat is out of action.'; end if;
  update saved_boats set fleet_item_id = p_item where id = p_saved;
end $$;

-- Where fleet items are crewed from now on (null: all the club's): Next used, In a crew for, and crews in a boat out of action.
create or replace function fleet_item_uses(p_items uuid[])
returns table (fleet_item_id uuid, boat_id uuid, boat_name text, session_id uuid, practice_id uuid, event_id uuid,
               starts_at timestamptz, title text)
language sql stable security definer set search_path = public as $$
  select b.fleet_item_id, b.id, b.name, ws.id, ws.practice_id, ws.event_id, ws.starts_at, ws.title
  from session_boats b
  join water_sessions ws on ws.id = b.session_id
  join fleet_items f on f.id = b.fleet_item_id
  where (p_items is null or b.fleet_item_id = any(p_items))
    and f.club_id = my_club_id() and can_organise_races(f.club_id)
    and coalesce(ws.ends_at, ws.starts_at) >= now()
  order by ws.starts_at, b.position;
$$;

-- Tells the coaches who made the sessions crewed in a boat that it's out of action. Internal.
create or replace function alert_boat_out(p_item uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  begin
    insert into notifications (recipient_id, actor_id, kind, club_id, fleet_item_id)
    select distinct ws.created_by, auth.uid(), 'boat_out', f.club_id, f.id
    from fleet_items f
    join session_boats b on b.fleet_item_id = f.id
    join water_sessions ws on ws.id = b.session_id
    where f.id = p_item and ws.created_by is not null and ws.created_by <> auth.uid()
      and coalesce(ws.ends_at, ws.starts_at) >= now();
  exception when others then
    raise warning 'boat alerts: %', sqlerrm;
  end;
end $$;

-- Adds or changes a boat or oars. Condition: 'ok', 'attention' or 'out' (Out of action).
create or replace function save_fleet_item(
  p_item uuid, p_kind text, p_name text, p_boat_type text, p_make text, p_crew_weight text, p_condition text,
  p_condition_note text, p_position int
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
  v_old fleet_items;
  v_id uuid := p_item;
  v_condition text := coalesce(p_condition, 'ok');
begin
  if not can_organise_races(v_club) then raise exception 'Only your club''s coaches and admins can change the fleet.'; end if;
  if p_kind is null or p_kind not in ('boat', 'oars') then raise exception 'Choose a boat or oars.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Give it a name.'; end if;
  if v_condition not in ('ok', 'attention', 'out') then raise exception 'Choose OK, Damage reported or Out of action.'; end if;
  if char_length(coalesce(p_boat_type, '')) > 30 or char_length(coalesce(p_make, '')) > 40
     or char_length(coalesce(p_crew_weight, '')) > 30 or char_length(coalesce(p_condition_note, '')) > 200 then
    raise exception 'That''s too long.';
  end if;
  if v_id is not null then
    select * into v_old from fleet_items where id = v_id and club_id = v_club for update;
    if v_old.id is null then raise exception 'That boat no longer exists.'; end if;
    update fleet_items set kind = p_kind, name = btrim(p_name), boat_type = nullif(btrim(coalesce(p_boat_type, '')), ''),
      make = nullif(btrim(coalesce(p_make, '')), ''), crew_weight = nullif(btrim(coalesce(p_crew_weight, '')), ''),
      condition = v_condition, condition_note = nullif(btrim(coalesce(p_condition_note, '')), ''),
      out_since = case when v_condition = 'out' then coalesce(v_old.out_since, now()) end,
      position = coalesce(p_position, v_old.position), updated_at = now()
    where id = v_id;
  else
    insert into fleet_items (club_id, kind, name, boat_type, make, crew_weight, condition, condition_note, out_since, position)
    values (v_club, p_kind, btrim(p_name), nullif(btrim(coalesce(p_boat_type, '')), ''), nullif(btrim(coalesce(p_make, '')), ''),
            nullif(btrim(coalesce(p_crew_weight, '')), ''), v_condition, nullif(btrim(coalesce(p_condition_note, '')), ''),
            case when v_condition = 'out' then now() end,
            coalesce(p_position, (select max(position) + 1 from fleet_items where club_id = v_club), 0))
    returning id into v_id;
  end if;
  if v_condition = 'out' and v_old.condition is distinct from 'out' then perform alert_boat_out(v_id); end if;
  return v_id;
end $$;

create or replace function delete_fleet_item(p_item uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from fleet_items f where f.id = p_item and can_organise_races(f.club_id)) then
    raise exception 'Only your club''s coaches and admins can change the fleet.';
  end if;
  delete from fleet_items where id = p_item;
end $$;

-- Report damage: any member, for their club's boat or oars, with an optional photo they uploaded to the damage bucket.
create or replace function report_damage(p_item uuid, p_what text, p_photo_path text, p_practice uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  f fleet_items;
  v_id uuid;
begin
  select * into f from fleet_items where id = p_item for update;
  if f.id is null or f.club_id is distinct from my_club_id() then raise exception 'That boat isn''t in your club.'; end if;
  if char_length(btrim(coalesce(p_what, ''))) not between 1 and 1000 then raise exception 'Say what''s wrong.'; end if;
  if p_photo_path is not null and (char_length(p_photo_path) > 300 or split_part(p_photo_path, '/', 1) <> auth.uid()::text) then
    raise exception 'That photo isn''t yours.';
  end if;
  insert into damage_reports (club_id, item_id, reported_by, what, photo_path, practice_id)
  values (f.club_id, f.id, auth.uid(), btrim(p_what), nullif(p_photo_path, ''),
          (select id from practices where id = p_practice and club_id = f.club_id))
  returning id into v_id;
  if f.condition = 'ok' then
    update fleet_items set condition = 'attention', condition_note = left(btrim(p_what), 200), updated_at = now() where id = f.id;
  end if;
  return v_id;
end $$;

-- Fixed: the boat is OK again (unless other reports are still open). Out of action: crews can't be put in it, and the
-- coaches of sessions it's crewed for are told.
create or replace function resolve_damage(p_report uuid, p_resolution text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r damage_reports;
  f fleet_items;
begin
  select * into r from damage_reports where id = p_report for update;
  if r.id is null then raise exception 'That report no longer exists.'; end if;
  if not can_organise_races(r.club_id) then raise exception 'Only your club''s coaches and admins can change the fleet.'; end if;
  if p_resolution is null or p_resolution not in ('fixed', 'out') then raise exception 'Choose Fixed or Out of action.'; end if;
  select * into f from fleet_items where id = r.item_id for update;
  if p_resolution = 'fixed' then
    update damage_reports set resolved_at = now(), resolution = 'fixed', resolved_by = auth.uid() where id = p_report;
    if not exists (select 1 from damage_reports d where d.item_id = f.id and d.resolved_at is null) then
      update fleet_items set condition = 'ok', condition_note = null, out_since = null, updated_at = now() where id = f.id;
    end if;
  else
    -- It stays open until it's fixed.
    update damage_reports set resolution = 'out', resolved_by = auth.uid() where id = p_report;
    update fleet_items set condition = 'out', condition_note = left(r.what, 200), out_since = coalesce(out_since, now()),
      updated_at = now() where id = f.id;
    if f.condition <> 'out' then perform alert_boat_out(f.id); end if;
  end if;
end $$;

-- Damage photos: a private bucket. Each member uploads to their own folder; the photo is seen by them and, once it's on a
-- report, by their club's coaches and admins.
insert into storage.buckets (id, name, public) values ('damage', 'damage', false) on conflict (id) do nothing;

create or replace function can_see_damage_photo(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from damage_reports d where d.photo_path = p_name and can_organise_races(d.club_id));
$$;

drop policy if exists damage_own_folder_insert on storage.objects;
create policy damage_own_folder_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'damage' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists damage_read on storage.objects;
create policy damage_read on storage.objects
  for select to authenticated
  using (bucket_id = 'damage' and ((storage.foldername(name))[1] = auth.uid()::text or can_see_damage_photo(name)));
drop policy if exists damage_own_folder_delete on storage.objects;
create policy damage_own_folder_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'damage' and (storage.foldername(name))[1] = auth.uid()::text);

-- MARK: - 6. Committee and documents

alter table club_committee enable row level security;
-- Members see the roles shown to rowers (the welfare and safety officers); coaches and admins every role.
drop policy if exists read_own_club on club_committee;
create policy read_own_club on club_committee for select to authenticated
  using (club_id = my_club_id() and (shown_to_rowers or can_organise_races(club_id)));

create or replace function save_committee_role(p_role uuid, p_title text, p_user uuid, p_shown boolean, p_duty text, p_position int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
  v_id uuid := p_role;
begin
  if v_club is null or not is_club_admin(v_club) then raise exception 'Only your club''s admins can change the committee.'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 60 then raise exception 'Name the role.'; end if;
  if p_duty is not null and p_duty not in ('welfare', 'safety') then raise exception 'Choose welfare, safety or none.'; end if;
  if p_user is not null and not exists (select 1 from profiles where id = p_user and club_id = v_club) then
    raise exception 'They aren''t in your club.';
  end if;
  -- The safety officer reads medical notes, which an admin who isn't a coach doesn't: such an admin can't give it to themselves.
  if p_duty = 'safety' and p_user = auth.uid() and not is_club_coach(v_club) then
    raise exception 'Someone else has to make you the safety officer.';
  end if;
  if v_id is null then
    insert into club_committee (club_id, title, user_id, shown_to_rowers, duty, position)
    values (v_club, btrim(p_title), p_user, coalesce(p_shown, false), p_duty,
            coalesce(p_position, (select max(position) + 1 from club_committee where club_id = v_club), 0))
    returning id into v_id;
  else
    update club_committee set title = btrim(p_title), user_id = p_user, shown_to_rowers = coalesce(p_shown, false), duty = p_duty,
      position = coalesce(p_position, position), updated_at = now()
    where id = v_id and club_id = v_club;
    if not found then raise exception 'That role no longer exists.'; end if;
  end if;
  return v_id;
end $$;

create or replace function delete_committee_role(p_role uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from club_committee c where c.id = p_role and is_club_admin(c.club_id)) then
    raise exception 'Only your club''s admins can change the committee.';
  end if;
  delete from club_committee where id = p_role;
end $$;

create table if not exists club_documents (
  id         uuid primary key default gen_random_uuid(),
  club_id    uuid not null references clubs on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 80),
  kind       text not null check (kind in ('link', 'text')),
  url        text check (url is null or (char_length(url) <= 1000 and url ~* '^https?://')),
  body       text check (body is null or char_length(body) <= 10000),
  position   int not null default 0,
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'link' and url is not null) or (kind = 'text' and body is not null))
);
create index if not exists club_documents_club on club_documents (club_id, position);
alter table club_documents enable row level security;
drop policy if exists read_own_club on club_documents;
create policy read_own_club on club_documents for select to authenticated using (club_id = my_club_id());

-- A link (https://…) or a text the club writes (How to pay the club).
create or replace function save_club_document(p_doc uuid, p_title text, p_kind text, p_url text, p_body text, p_position int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_club uuid := my_club_id();
  v_id uuid := p_doc;
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if v_club is null or not is_club_admin(v_club) then raise exception 'Only your club''s admins can change documents.'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 80 then raise exception 'Give it a title.'; end if;
  if p_kind is null or p_kind not in ('link', 'text') then raise exception 'Choose a link or text.'; end if;
  if p_kind = 'link' and (v_url is null or v_url !~* '^https?://' or char_length(v_url) > 1000) then
    raise exception 'Enter a link starting https://';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) > 10000) then raise exception 'Write the text, up to 10,000 characters.'; end if;
  if v_id is null then
    insert into club_documents (club_id, title, kind, url, body, position, created_by)
    values (v_club, btrim(p_title), p_kind, case when p_kind = 'link' then v_url end, case when p_kind = 'text' then v_body end,
            coalesce(p_position, (select max(position) + 1 from club_documents where club_id = v_club), 0), auth.uid())
    returning id into v_id;
  else
    update club_documents set title = btrim(p_title), kind = p_kind, url = case when p_kind = 'link' then v_url end,
      body = case when p_kind = 'text' then v_body end, position = coalesce(p_position, position), updated_at = now()
    where id = v_id and club_id = v_club;
    if not found then raise exception 'That document no longer exists.'; end if;
  end if;
  return v_id;
end $$;

create or replace function delete_club_document(p_doc uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from club_documents d where d.id = p_doc and is_club_admin(d.club_id)) then
    raise exception 'Only your club''s admins can change documents.';
  end if;
  delete from club_documents where id = p_doc;
end $$;

-- MARK: - 7. Alerts, and who may call what

-- fee_new, fee_reminder: a fee (fee_id). race_travel: travel published (event_id). boat_out: a boat out of action (fleet_item_id).
alter table notifications add column if not exists fee_id uuid references fees on delete cascade;
alter table notifications add column if not exists fleet_item_id uuid references fleet_items on delete cascade;
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('comment', 'reply', 'pb', 'club_post', 'club_invite', 'new_workout',
                  'new_practice', 'practice_changed', 'practice_cancelled', 'practice_reminder', 'new_event',
                  'boat_seat', 'announcement', 'rank_change', 'turns_post',
                  'workout_reminder', 'availability_ask', 'crew_ask',
                  'fee_new', 'fee_reminder', 'race_travel', 'boat_out'));

do $$
declare
  f text;
begin
  -- Helpers: only other functions and triggers call them.
  foreach f in array array[
    'fee_audience_has(uuid, uuid)', 'fee_audience(uuid)', 'sync_fee_members(uuid)', 'sync_member_fees(uuid)', 'fees_for_joiner()',
    'fees_for_club_joiner()', 'alert_fee(uuid, uuid[], text)', 'organised_race(uuid)', 'default_safety_rules(uuid)',
    'clubs_default_safety_rules()', 'session_boats_fleet_item()', 'alert_boat_out(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'is_club_admin(uuid)', 'is_safety_officer(uuid)', 'can_manage_safety(uuid)', 'my_club_id()', 'can_see_fee(uuid)',
    'can_see_fee_people(uuid)', 'can_organise_races(uuid)', 'in_my_published_vehicle(uuid)', 'can_see_damage_photo(text)',
    'save_fee(uuid, text, text, int, date, text, boolean, int, date, uuid[], jsonb, boolean)', 'close_fee(uuid)', 'reopen_fee(uuid)',
    'set_fee_member(uuid, uuid, text, int, date, text)', 'add_fee_people(uuid, uuid[])', 'fee_places_taken(uuid[])',
    'fee_answer(uuid, boolean)', 'fee_says_paid(uuid, text)', 'save_fee_order(uuid, jsonb)', 'remind_fee(uuid, uuid[])',
    'save_race_entry(uuid, text, boolean)', 'set_race_entries_meta(uuid, date, int)', 'add_race_fee(uuid, text, date, text, boolean)',
    'save_race_vehicle(uuid, uuid, text, text, uuid, int, time, text, timestamptz, text, uuid[], uuid[])',
    'delete_race_vehicle(uuid)', 'set_race_seat(uuid, uuid, uuid)', 'publish_race_travel(uuid)', 'race_driver_answer(uuid, text, int)',
    'safety_details(uuid[], boolean)', 'save_my_safety(jsonb)', 'record_safety_test(uuid[], text, date)', 'set_safety_launch_driver(uuid, boolean)',
    'save_safety_rules(text, boolean, boolean, boolean, boolean, boolean)', 'set_water_flag(text, text)', 'set_launch_driver(uuid, uuid)',
    'report_incident(uuid, timestamptz, text)', 'set_boat_fleet_item(uuid, uuid)', 'set_saved_boat_fleet_item(uuid, uuid)',
    'fleet_item_uses(uuid[])', 'save_fleet_item(uuid, text, text, text, text, text, text, text, int)', 'delete_fleet_item(uuid)',
    'report_damage(uuid, text, text, uuid)', 'resolve_damage(uuid, text)', 'save_committee_role(uuid, text, uuid, boolean, text, int)',
    'delete_committee_role(uuid)', 'save_club_document(uuid, text, text, text, text, int)', 'delete_club_document(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- Reads go through the rules above; every write through the functions (truncate too, which skips row level security).
revoke all on fees, fee_squads, fee_people, fee_items, fee_members, fee_orders, race_entries, race_vehicles, race_vehicle_boats,
  race_seats, race_drivers, club_safety_rules, incident_reports, fleet_items, damage_reports, club_committee, club_documents
  from anon, authenticated;
grant select on fees, fee_squads, fee_people, fee_items, fee_members, fee_orders, race_entries, race_vehicles, race_vehicle_boats,
  race_seats, race_drivers, club_safety_rules, incident_reports, fleet_items, damage_reports, club_committee, club_documents to authenticated;

commit;

-- The API sees the new tables and functions straight away.
notify pgrst, 'reload schema';

select 'Club management is set up.' as result;
