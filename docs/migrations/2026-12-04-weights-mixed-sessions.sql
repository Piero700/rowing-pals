-- Weights and mixed sessions (decision 116, user 2026-12-04). Run once in the Supabase SQL editor,
-- staging first. Safe to run again. The app reads the new columns if they're there, so builds
-- before and after it keep working; a coach can only SAVE a weights or mixed session once it has run.
--
-- A weights or mixed session is a practice (times, place, squads, weekly series, Available /
-- Can't, register and reminders all as before) with:
--   * kind   — 'practice' (an ordinary one), 'weights' or 'mixed' (circuits);
--   * plan   — the ordered list the coach sets, up to 30 items:
--       {"type":"exercise","name":"Back squat","sets":4,"reps":6,"unit":"reps"|"seconds",
--        "load":{"kind":"kg"|"percent"|"bodyweight","value":70}|null,"note":"…"|null}
--       {"type":"erg","measure":"time"|"distance","value":1200000 (ms) or 2000 (m),
--        "rate":20|null,"note":"…"|null}   — erg pieces in mixed sessions only;
--   * rounds — how many times the whole plan is done (1–20).
-- Nothing a rower does here is logged as training (decision 54: only erg sessions are logged).

begin;

alter table practices add column if not exists kind text not null default 'practice';
alter table practices drop constraint if exists practices_kind_check;
alter table practices add constraint practices_kind_check check (kind in ('practice', 'weights', 'mixed'));

alter table practices add column if not exists plan jsonb not null default '[]'::jsonb;
alter table practices drop constraint if exists practices_plan_check;
alter table practices add constraint practices_plan_check
  check (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) <= 30);

alter table practices add column if not exists rounds int not null default 1;
alter table practices drop constraint if exists practices_rounds_check;
alter table practices add constraint practices_rounds_check check (rounds between 1 and 20);

-- Set a practice's kind, plan and rounds (its club's coaches). p_rest_of_series: this one and every
-- later one in its series that isn't cancelled, as update_practice does. The app calls this right
-- after create_practice / update_practice for a weights or mixed session.
create or replace function set_practice_plan(
  p_practice uuid, p_rest_of_series boolean, p_kind text, p_plan jsonb, p_rounds int
)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row practices;
  v_plan jsonb := coalesce(p_plan, '[]'::jsonb);
begin
  select * into v_row from practices where id = p_practice;
  if v_row.id is null then raise exception 'That practice no longer exists.'; end if;
  if not is_club_coach(v_row.club_id) then raise exception 'Only your club''s coaches can change practices.'; end if;
  if p_kind is null or p_kind not in ('practice', 'weights', 'mixed') then
    raise exception 'That isn''t a kind of session.';
  end if;
  if jsonb_typeof(v_plan) <> 'array' or jsonb_array_length(v_plan) > 30 then
    raise exception 'A plan can have up to 30 items.';
  end if;
  if p_rounds is null or p_rounds < 1 or p_rounds > 20 then
    raise exception 'Rounds go from 1 to 20.';
  end if;

  update practices pr set kind = p_kind, plan = v_plan, rounds = p_rounds
  where pr.id = p_practice
     or (coalesce(p_rest_of_series, false) and v_row.series_id is not null
         and pr.series_id = v_row.series_id and pr.starts_at >= v_row.starts_at and not pr.cancelled);
end $$;

grant execute on function set_practice_plan(uuid, boolean, text, jsonb, int) to authenticated;

commit;
