-- Delete fee (2026-12-20, after testing club management on staging): a fee made by mistake can be deleted while nobody has any
-- money recorded against it (no one Paid, Part paid or Says they've paid; Waived and Not this time don't count). Once someone has,
-- the fee can only be closed, so a record of money is never wiped. Everyone on it, its items, orders and alerts go with it
-- (on delete cascade). Nobody is told. Needs 2026-12-20-club-management.sql. Safe to run twice.

create or replace function delete_fee(p_fee uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from fees f where f.id = p_fee and is_club_admin(f.club_id)) then
    raise exception 'Only your club''s admins can change fees.';
  end if;
  if exists (select 1 from fee_members m where m.fee_id = p_fee
             and (m.status in ('paid', 'part_paid', 'says_paid') or m.amount_paid_pence > 0)) then
    raise exception 'Someone has paid this fee, so it can only be closed.';
  end if;
  delete from fees where id = p_fee;
end $$;

revoke all on function delete_fee(uuid) from public, anon;
grant execute on function delete_fee(uuid) to authenticated;

notify pgrst, 'reload schema';
