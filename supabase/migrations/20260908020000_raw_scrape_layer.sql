-- Raw scrape layer in Supabase (PIP-556 phase 3).
--
-- Moves the raw scraper output for MCL and the Michigan Admin Code out of Mongo
-- raw_scrapped_data. The refined corpus (Mongo mackinac_research_docs) is NOT
-- affected and stays where it is -- only the pre-refinement layer moves.
--
-- Raw scrape output is regenerable: re-running the scraper reproduces it. That
-- is what makes this a safe first candidate to move, and why phase 6 can drop
-- the Mongo collection outright.
--
-- Two backend-owned tables, written by Mackinac-Research-API with the
-- service-role key:
--   raw_scrape_runs -- one row per scrape run per source
--   raw_scrape_docs -- one row per scraped document within a run
--
-- Model: scrapers/ag_opinions_supabase.py and
-- 20260831200000_ag_opinion_scrape_tables.sql, the only existing raw layer in
-- Supabase. Unrelated to the Bill Tracker tables (bills, bill_status_history,
-- bill_documents), which hold product data written straight from the bills
-- scraper with no raw layer at all.
--
-- RLS is enabled with NO user policies: nothing in the SPA reads these tables,
-- so only the service role can touch them.

create table if not exists raw_scrape_runs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  source text not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  doc_count integer not null default 0,
  -- Mongo has no equivalent: "latest run" there is the newest *document*, so a
  -- crashed scrape wins and gets synced. Tracking status lets the reader ask
  -- for the newest COMPLETE run instead, which is PIP-556's original concern
  -- solved structurally rather than by threshold.
  status text not null default 'in_progress',
  stats jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint raw_scrape_runs_source_run_unique unique (source, run_id),
  constraint raw_scrape_runs_status_check
    check (status in ('in_progress', 'complete', 'failed')),
  constraint raw_scrape_runs_doc_count_nonneg check (doc_count >= 0)
);

comment on table raw_scrape_runs is
  'PIP-556: one row per raw scrape run per source. status lets the sync read the newest COMPLETE run rather than the newest document.';

comment on column raw_scrape_runs.stats is
  'Scraper-reported run counters, verbatim. Diagnostics only -- never read by the sync.';

create table if not exists raw_scrape_docs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  source text not null,
  -- Natural key within a run. section_number for MCL; "<department>:<page_num>"
  -- for admin code, which has no section number at all. NOT NULL so the unique
  -- constraint actually bites -- Postgres permits unlimited NULLs in a unique
  -- index, which would silently allow duplicate admin-code rows.
  doc_key text not null,
  -- Denormalised out of payload purely so the sync can filter and count on it
  -- without unpacking JSON. Null for admin-code rows.
  section_number text,
  scraped_at timestamptz not null default now(),
  -- The scraped document verbatim, minus the columns above. Two shapes share
  -- this table -- MCL carries 18 keys, admin code 9, with little overlap -- so
  -- a JSONB payload preserves both without a discriminator, and adding a field
  -- to a scraper needs no migration. Deliberate deviation from the AG tables'
  -- typed columns: this is a lift-and-shift where byte fidelity matters more
  -- than queryability, and only the four columns above are ever filtered on.
  payload jsonb not null,
  created_at timestamptz not null default now(),
  constraint raw_scrape_docs_run_key_unique unique (source, run_id, doc_key),
  constraint raw_scrape_docs_run_fkey
    foreign key (source, run_id)
    references raw_scrape_runs (source, run_id)
    on delete cascade
);

comment on table raw_scrape_docs is
  'PIP-556: raw scraper output (pre-refinement) for MCL and Michigan Admin Code. Refined docs live in Mongo mackinac_research_docs. Regenerable by re-running the scraper.';

comment on column raw_scrape_docs.doc_key is
  'Natural key within a run: section_number for MCL, "<department>:<page_num>" for admin code.';

-- Every raw document in a run -- the sync's main read.
create index if not exists raw_scrape_docs_source_run_idx
  on raw_scrape_docs (source, run_id);

-- Single-section lookup (scripts/sync_mcl_sections.py).
create index if not exists raw_scrape_docs_section_idx
  on raw_scrape_docs (source, run_id, section_number);

-- Newest complete run for a source.
create index if not exists raw_scrape_runs_latest_idx
  on raw_scrape_runs (source, status, started_at desc);

create trigger raw_scrape_runs_set_updated_at
  before update on raw_scrape_runs
  for each row execute function handle_updated_at();

-- Service-role only: RLS on, no policies.
alter table raw_scrape_runs enable row level security;
alter table raw_scrape_docs enable row level security;
