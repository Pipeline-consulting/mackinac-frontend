-- "Position set by" (set_by, set_at) names who last changed a bill's
-- position (PIP-1643). The app sends a stamp with every position save, and
-- this keeps the earlier one when the save does not change the position:
-- re-picking it, or applying it to a tie-barred package where some bills
-- already have it. It is checked here rather than in the app so that a save
-- racing someone else's change compares against the row actually being
-- updated.
create or replace function public.mcpp_positions_keep_position_stamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.position is not distinct from old.position then
    new.set_by := old.set_by;
    new.set_at := old.set_at;
  end if;
  return new;
end;
$$;

drop trigger if exists mcpp_positions_keep_position_stamp on public.mcpp_positions;

create trigger mcpp_positions_keep_position_stamp
  before update on public.mcpp_positions
  for each row execute function public.mcpp_positions_keep_position_stamp();
