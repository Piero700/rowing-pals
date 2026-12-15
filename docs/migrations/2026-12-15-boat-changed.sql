-- Changed since published (decision 130, web review Phase 2, part 5).
--
-- A published boat that changes goes back to "not published" (sent_at is emptied), which can't be told from one that was
-- never published. last_sent_at remembers when it was last published, so the coach website can say "Changed since
-- published". Nothing else reads it: alerts, the Feed and the iPhone app work as before.
--
-- It also adds save_linked_boat: the website's Save boat for a boat that came from a saved crew. The boat changes, the
-- saved crew doesn't, and the two stay linked (save_session_boat either rewrites the saved crew or drops the link).
--
-- Safe to run twice.

begin;

alter table session_boats add column if not exists last_sent_at timestamptz;

create or replace function remember_boat_sent()
returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.last_sent_at := coalesce(new.sent_at, old.sent_at, old.last_sent_at);
  else
    new.last_sent_at := new.sent_at;
  end if;
  return new;
end $$;

revoke all on function remember_boat_sent() from public, anon, authenticated;

drop trigger if exists remember_boat_sent on session_boats;
create trigger remember_boat_sent before insert or update on session_boats
  for each row execute function remember_boat_sent();

-- The boats published so far.
update session_boats set last_sent_at = sent_at where sent_at is not null and last_sent_at is null;

-- save_session_boat checks who may do this and what is saved.
create or replace function save_linked_boat(
  p_boat uuid, p_session uuid, p_name text, p_type text, p_rigging text, p_sides text, p_seats jsonb, p_colour text default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_saved uuid := (select saved_boat_id from session_boats where id = p_boat and session_id = p_session);
  v_id uuid;
begin
  v_id := save_session_boat(p_boat, p_session, p_name, p_type, p_rigging, p_sides, p_seats, false, p_colour);
  update session_boats set saved_boat_id = v_saved where id = v_id and v_saved is not null;
  return v_id;
end $$;

revoke all on function save_linked_boat(uuid, uuid, text, text, text, text, jsonb, text) from public, anon;
grant execute on function save_linked_boat(uuid, uuid, text, text, text, text, jsonb, text) to authenticated;

commit;

notify pgrst, 'reload schema';
