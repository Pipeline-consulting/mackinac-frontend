-- Every lawmaker who sponsored a Bill Tracker bill, with how many, for the
-- feed's Sponsor filter (PIP-1522). A session has ~150 sponsors and all
-- sessions ~1,050, over ~4,300 and ~81,000 bills, which is too much to page
-- through in the browser. This returns them in one JSON array (one row, so
-- PostgREST's row cap does not apply): [{"name": "Luke Meerman", "bills": 32}].
-- With no cycle it covers every session, for "Search all sessions".
--
-- Names are returned exactly as stored in bills.sponsor: the feed filters
-- with an exact match on that column. The app sorts the list itself, the same
-- way as its other pick lists, so no order is applied here.
--
-- SECURITY INVOKER: the bills table's own policy decides what is read, so
-- only Bill Tracker users get anything back.

create or replace function public.bill_sponsors(p_cycle text default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(
    jsonb_agg(jsonb_build_object('name', s.sponsor, 'bills', s.bills)),
    '[]'::jsonb
  )
  from (
    select b.sponsor, count(*) as bills
    from public.bills b
    where (p_cycle is null or b.legislative_cycle = p_cycle)
      and btrim(coalesce(b.sponsor, '')) <> ''
    group by b.sponsor
  ) s;
$$;

revoke execute on function public.bill_sponsors(text) from public, anon;
grant execute on function public.bill_sponsors(text) to authenticated;
