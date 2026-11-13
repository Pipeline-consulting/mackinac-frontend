-- Find a lawmaker's bills (PIP-1522): the feed's Sponsor filter, its
-- Sponsor (A–Z) sort, and the list of lawmakers for the filter.
--
-- sponsor_sort is the primary sponsor as the feed uses it: trimmed of spaces,
-- tabs and line breaks (as the app trims names), and NULL when blank, so
-- " Smith" and "Smith" are one lawmaker and a blank sponsor sorts with the
-- missing ones (last), not first. The filter, the sort and the list below all
-- use it, so they agree on names, counts and order (the database's collation
-- for both the feed and the list). Generated, so writers of bills.sponsor
-- need no change.

alter table public.bills
  add column if not exists sponsor_sort text
  generated always as (nullif(btrim(sponsor, E' \t\r\n'), '')) stored;

create index if not exists bills_cycle_sponsor_sort_idx
  on public.bills (legislative_cycle, sponsor_sort);

-- Every lawmaker who sponsored a bill, with how many, in the feed's sort
-- order. A session has ~150 sponsors and all sessions ~1,050, over ~4,300 and
-- ~81,000 bills, which is too much to page through in the browser. This
-- returns them in one JSON array (one row, so PostgREST's row cap does not
-- apply): [{"name": "Luke Meerman", "bills": 32}]. With no cycle it covers
-- every session, for "Search all sessions".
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
    jsonb_agg(jsonb_build_object('name', s.name, 'bills', s.bills) order by s.name),
    '[]'::jsonb
  )
  from (
    select b.sponsor_sort as name, count(*) as bills
    from public.bills b
    where (p_cycle is null or b.legislative_cycle = p_cycle)
      and b.sponsor_sort is not null
    group by b.sponsor_sort
  ) s;
$$;

revoke execute on function public.bill_sponsors(text) from public, anon;
grant execute on function public.bill_sponsors(text) to authenticated;
