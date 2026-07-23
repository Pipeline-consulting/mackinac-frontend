-- BT-01 / PIP-677 — Bill Tracker public legislative data
-- Tables: bills, bill_status_history, bill_documents
-- Apply on STAGING first, then promote to prod.
-- Design doc: Mackinac-Research-API repo, Wiki/BILL_TRACKER_SCHEMA_PLAN.md
--
-- Writes come exclusively from the bills scraper in the Mackinac-Research-API
-- repo (scrapers/bills_supabase.py) via the service-role key (bypasses RLS).
-- RLS is enabled with public read-only policies; the full RLS pass for
-- internal tables is BT-03.

-- ---------------------------------------------------------------------------
-- updated_at trigger helper
-- ---------------------------------------------------------------------------
create or replace function bill_tracker_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- bills
-- ---------------------------------------------------------------------------
create table if not exists bills (
  id uuid primary key default gen_random_uuid(),

  -- Identity. Display string is app-layer: bill_type || ' ' || bill_number.
  -- Chamber (House/Senate) is DERIVED from bill_type, never stored.
  bill_type text not null check (bill_type in ('HB','SB','HR','SR','HCR','SCR','HJR','SJR')),
  bill_number text not null,                 -- digits only, leading zeros stripped ("759")
  legislative_cycle text not null,           -- e.g. "2025-2026"

  title text,
  description text,                          -- short digest shown on feed/detail cards

  sponsor text,                              -- primary sponsor (parsed from #SponsorList)
  co_sponsors text[] not null default '{}',
  committee text,                            -- latest "referred to Committee on …" target

  status text check (status in (
    'introduced','in_committee','committee_passed','passed_house',
    'passed_senate','enrolled','signed','vetoed','died'
  )),
  status_raw text,                           -- verbatim last-action/status line from the site

  last_action text,                          -- feed column + default "recent action" sort
  last_action_at date,
  introduced_date date,

  full_text_url text,                        -- most authoritative text version link
  impact_areas text[] not null default '{}', -- site categories (MCPP taxonomy TBD)
  summaries jsonb,                           -- raw Analysis-section texts (Phase 2 AI input)

  source_id text not null unique,            -- canonical site ID, e.g. "2025-SB-0759"
  source_url text,                           -- bill page URL on legislature.mi.gov
  content_hash text,                         -- change detection (skip unchanged bills)
  scraped_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Prevents cross-cycle number collisions (numbers reset every two years).
  unique (bill_type, bill_number, legislative_cycle)
);

create index if not exists bills_cycle_idx       on bills (legislative_cycle);
create index if not exists bills_status_idx      on bills (status);
create index if not exists bills_last_action_idx on bills (last_action_at desc);
create index if not exists bills_type_idx        on bills (bill_type);
create index if not exists bills_impact_gin      on bills using gin (impact_areas);

create trigger bills_set_updated_at
  before update on bills
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- bill_status_history — one row per legislative action (Details-page timeline,
-- "last action" derivation, and BT-04 MichiganVotes history all land here)
-- ---------------------------------------------------------------------------
create table if not exists bill_status_history (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,

  action text not null,                      -- verbatim, e.g. "REFERRED TO COMMITTEE ON …"
  action_date date,
  status text,                               -- normalized status this action maps to (nullable)

  journal text,                              -- e.g. "SJ 113"
  journal_detail text,                       -- e.g. "SJ 113 Pg. 1862"
  journal_url text,
  journal_type text,                         -- "House Journal" / "Senate Journal"

  sequence int,                              -- position in the bill's history table
  action_hash text not null,                 -- sha256(date|action|journal_detail) — dedup key
  source text not null default 'scraper',    -- 'scraper' | 'michiganvotes' (BT-04)

  created_at timestamptz not null default now(),

  unique (bill_id, action_hash)
);

create index if not exists bsh_bill_idx on bill_status_history (bill_id, sequence);

-- ---------------------------------------------------------------------------
-- bill_documents — scraped bill text versions (raw HTML incl. redline markup)
-- plus future user uploads (BT-15)
-- ---------------------------------------------------------------------------
create table if not exists bill_documents (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,

  name text,
  document_type text,                        -- introduced|engrossed|enrolled|analysis|unknown
  file_url text not null,
  file_type text,                            -- MIME; 'text/html' for scraped versions

  html_content text,                         -- full raw HTML — redlines (added/struck text) are product data
  content_hash text,                         -- skip rewriting unchanged blobs

  source text not null default 'scraper' check (source in ('scraper','upload')),
  uploaded_by uuid references auth.users(id),-- null for scraper rows

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (bill_id, file_url)
);

create index if not exists bd_bill_idx on bill_documents (bill_id);

create trigger bill_documents_set_updated_at
  before update on bill_documents
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS — public legislative data is world-readable; writes only via service role
-- ---------------------------------------------------------------------------
alter table bills enable row level security;
alter table bill_status_history enable row level security;
alter table bill_documents enable row level security;

create policy "bills are publicly readable"
  on bills for select using (true);

create policy "bill history is publicly readable"
  on bill_status_history for select using (true);

create policy "bill documents are publicly readable"
  on bill_documents for select using (true);
