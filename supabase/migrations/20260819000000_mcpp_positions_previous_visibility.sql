-- Track the visibility value immediately preceding each write, so
-- send-private-visibility-alert can derive "previousVisibility" server-side
-- instead of trusting it from the client.
--
-- previous_is_published mirrors is_published's tri-state meaning
-- (true = Public, false = Private, null = Unset). It is populated only on
-- UPDATE (OLD.is_published); on the first-ever INSERT for a bill there is no
-- OLD row, so it stays NULL — which correctly maps to "Unset" for a bill
-- with no prior position.

alter table public.mcpp_positions
  add column if not exists previous_is_published boolean;

create or replace function mcpp_positions_track_previous_visibility()
returns trigger
language plpgsql
as $$
begin
  new.previous_is_published = old.is_published;
  return new;
end;
$$;

create trigger mcpp_positions_track_previous_visibility
  before update on public.mcpp_positions
  for each row execute function mcpp_positions_track_previous_visibility();
