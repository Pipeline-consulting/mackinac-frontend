-- Michigan AG opinions scraper tables (PIP-1059).
--
-- Raw scraper output for the michigan.gov/ag/news/opinions ingestion lives
-- here, NOT in Mongo: Mongo mackinac_research_docs holds only the refined,
-- retrievable documents, and Mongo raw_scrapped_data is untouched by this
-- pipeline (decision 2026-08-31).
--
-- Three backend-owned tables, written by Mackinac-Research-API
-- scrapers/ag_opinions_supabase.py with the service-role key:
--   ag_opinion_scrape_runs — one row per scrape run (the 20/9/11 counts)
--   ag_opinion_scrape_rows — one row per opinions-table row per run
--   ag_opinion_backlog     — the out-of-scope Archives rows (PIP-876's input)
--
-- RLS is enabled with NO user policies: nothing in the SPA reads these
-- tables, so only the service role can touch them.

create table if not exists ag_opinion_scrape_runs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null unique,
  scraped_at timestamptz not null default now(),
  rows_total integer not null,
  rows_in_scope integer not null,
  rows_pending integer not null,
  in_scope_opinion_numbers integer[] not null default '{}',
  pending_opinion_numbers integer[] not null default '{}',
  table_updated_label text,
  created_at timestamptz not null default now(),
  constraint ag_opinion_scrape_runs_counts_sum check (
    rows_total = rows_in_scope + rows_pending
  )
);

comment on table ag_opinion_scrape_runs is
  'PIP-1059: one row per AG-opinions scrape run; makes the in-scope/pending counts a single-hop query.';

create table if not exists ag_opinion_scrape_rows (
  id uuid primary key default gen_random_uuid(),
  run_id text not null,
  source text not null default 'michigan_ag_opinions',
  scraped_at timestamptz not null default now(),
  opinion_number integer not null,
  opinion_number_raw text,
  year integer,
  topic text,
  -- Verbatim from the page href (absolutized); rev=/hash= params are not
  -- constructable, so this is the only valid copy of the PDF URL.
  document_url text,
  document_url_kind text,
  document_href_cell text,
  all_hrefs jsonb,
  status text not null,
  in_scope boolean not null default false,
  source_url text,
  http_status integer,
  content_type text,
  pdf_sha256 text,
  page_count integer,
  raw_text text,
  content_hash text,
  character_count integer,
  created_at timestamptz not null default now(),
  constraint ag_opinion_scrape_rows_status check (
    status in ('scraped', 'pending_archive', 'download_failed')
  ),
  constraint ag_opinion_scrape_rows_run_opinion_unique unique (run_id, opinion_number)
);

comment on table ag_opinion_scrape_rows is
  'PIP-1059: raw AG-opinions scraper output (pre-refinement). Refined docs live in Mongo mackinac_research_docs.';

create index if not exists ag_opinion_scrape_rows_run_id_idx
  on ag_opinion_scrape_rows (run_id);

create index if not exists ag_opinion_scrape_rows_status_idx
  on ag_opinion_scrape_rows (status);

create table if not exists ag_opinion_backlog (
  opinion_number integer primary key,
  year integer,
  topic text,
  -- The Archives of Michigan collection URL, verbatim.
  link_url text,
  link_kind text,
  document_href_cell text,
  status text not null default 'pending_archive',
  owner_ticket text not null default 'PIP-876',
  first_seen_run_id text,
  last_seen_run_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table ag_opinion_backlog is
  'PIP-1059: AG opinions visible on michigan.gov but only reachable via the Archives of Michigan (out of scope; PIP-876). Never embedded, never read by search.';

-- Service-role only: RLS on, no policies.
alter table ag_opinion_scrape_runs enable row level security;
alter table ag_opinion_scrape_rows enable row level security;
alter table ag_opinion_backlog enable row level security;
