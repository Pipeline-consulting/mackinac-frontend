-- Every Official Category on the Bill Tracker's bills, for its filter
-- (PIP-1521). A category is a Legislature subject in bills.impact_areas.
--
-- The app collected them by reading bills.impact_areas: a session has ~3,800
-- bills with ~1,000 categories, and all sessions ~9,800 categories, which is
-- too much to page through in the browser. This returns the distinct values
-- in one array (one row, so PostgREST's row cap does not apply). With no
-- cycle it covers every session, for the feed's "Search all sessions".
--
-- SECURITY INVOKER: the bills table's own policy decides what is read, so
-- only Bill Tracker users get anything back.

create or replace function public.bill_official_categories(p_cycle text default null)
returns text[]
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(array_agg(distinct area order by area), '{}')
  from public.bills b
  cross join lateral unnest(b.impact_areas) as area
  where (p_cycle is null or b.legislative_cycle = p_cycle)
    and btrim(area) <> '';
$$;

revoke execute on function public.bill_official_categories(text) from public, anon;
grant execute on function public.bill_official_categories(text) to authenticated;
