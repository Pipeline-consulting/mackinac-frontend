-- Sponsor party, district and hometown for the Bill Tracker (PIP-1560).
--
-- bills.sponsor is the name as legislature.mi.gov prints it ("Edward W.
-- McBroom"). The roster Mackinac sends uses its own spelling ("Ed McBroom"),
-- so a sponsor is matched through legislator_sponsor_names: one row per
-- spelling and chamber seen on bills, plus each member's own roster spelling
-- and known nicknames. A bill matches only members of its own chamber (HB,
-- HR, HCR, HJR: House; SB, SR, SCR, SJR: Senate), so a member who changes
-- chamber mid-session can have a row in each. The scraper
-- keeps writing the same spelling, so a match holds across scrapes; a new
-- spelling shows the plain name until the roster script maps it.
--
-- Rows come from a separate seed migration written by
-- mackinac-backend/scripts/build_legislator_roster_migration.py (one per
-- session's roster). This file only adds the tables and the lookup. Nothing
-- here changes bills.

create table if not exists public.legislators (
  id uuid primary key default gen_random_uuid(),
  -- Same value as bills.legislative_cycle ("2025-2026"), so a 2023 bill never
  -- picks up a current member's party.
  legislative_cycle text not null,
  -- "103rd". For people; matching uses legislative_cycle.
  legislature text,
  chamber text not null
    constraint legislators_chamber_check check (chamber in ('house', 'senate')),
  district integer not null
    constraint legislators_district_check check (district > 0),
  -- The name as the roster spells it.
  name text not null
    constraint legislators_name_check check (char_length(btrim(name)) > 0),
  party text not null
    constraint legislators_party_check check (party in ('R', 'D', 'I')),
  -- The roster's Residence column (city or township).
  hometown text,
  notes text,
  -- The roster file the row came from.
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Keyed on the name, not the district: a member who replaces another
  -- mid-session shares the district.
  constraint legislators_cycle_chamber_name_key unique (legislative_cycle, chamber, name)
);

create trigger legislators_set_updated_at
  before update on public.legislators
  for each row execute function bill_tracker_set_updated_at();

create table if not exists public.legislator_sponsor_names (
  legislative_cycle text not null,
  -- The chamber of the bills this spelling appears on; the member's chamber.
  chamber text not null
    constraint legislator_sponsor_names_chamber_check check (chamber in ('house', 'senate')),
  -- Compared with bills.sponsor_sort (the trimmed sponsor).
  sponsor_name text not null,
  legislator_id uuid not null references public.legislators(id) on delete cascade,
  -- How the roster script matched it: canonical (the roster's own spelling),
  -- exact, normalized (punctuation, case, Jr.), first_last (middle names
  -- ignored), or alias (a hand-checked nickname or spacing difference).
  match_kind text not null
    constraint legislator_sponsor_names_match_kind_check
    check (match_kind in ('canonical', 'exact', 'normalized', 'first_last', 'alias')),
  created_at timestamptz not null default now(),
  primary key (legislative_cycle, chamber, sponsor_name)
);

create index if not exists legislator_sponsor_names_legislator_idx
  on public.legislator_sponsor_names (legislator_id);

alter table public.legislators enable row level security;
alter table public.legislator_sponsor_names enable row level security;

-- Read by Bill Tracker users, like bills. No insert, update or delete
-- policies: rows change only through migrations.
create policy "legislators readable by bill tracker"
  on public.legislators for select
  to authenticated
  using ((select public.can_access_bill_tracker((select auth.uid()))));

create policy "legislator_sponsor_names readable by bill tracker"
  on public.legislator_sponsor_names for select
  to authenticated
  using ((select public.can_access_bill_tracker((select auth.uid()))));

-- A computed relationship: the bill detail selects
-- `sponsor_legislator(party, district, hometown, ...)` on one bill and gets the
-- primary sponsor's roster row, or null when there is no match. ROWS 1 makes
-- PostgREST return an object, not an array. SECURITY INVOKER, so the policies
-- above apply.
--
-- Do not embed it in a list of bills (the feed): PostgREST runs it for every
-- matching bill before the sort and limit, and "All sessions" (~81,000 bills)
-- came close to the 8 s statement timeout. The feed reads
-- legislator_sponsor_names for one page's sponsors instead.
create or replace function public.sponsor_legislator(public.bills)
returns setof public.legislators
rows 1
language sql
stable
security invoker
set search_path = public
as $$
  select l.*
  from public.legislator_sponsor_names s
  join public.legislators l on l.id = s.legislator_id
  where s.legislative_cycle = $1.legislative_cycle
    and s.chamber = case upper(left($1.bill_type, 1))
                      when 'H' then 'house'
                      when 'S' then 'senate'
                    end
    and s.sponsor_name = $1.sponsor_sort
  limit 1;
$$;

revoke execute on function public.sponsor_legislator(public.bills) from public, anon;
grant execute on function public.sponsor_legislator(public.bills) to authenticated;
