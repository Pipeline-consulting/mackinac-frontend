-- Persist each Michigan Legislature bills list-scan / delta-detail run.
-- Written by Mackinac-Research-API scrapers/bills_supabase.py (service role).
-- The SPA does not read this table.

create table if not exists bill_scrape_runs (
  id uuid primary key default gen_random_uuid(),
  run_id text not null unique,
  status text not null,
  mode text not null,
  checkbox text,
  legislative_cycle text,
  session text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  list_rows integer not null default 0,
  detail_fetched integer not null default 0,
  inserted integer not null default 0,
  updated integer not null default 0,
  skipped integer not null default 0,
  list_skipped integer not null default 0,
  existing_changed integer not null default 0,
  errors integer not null default 0,
  written_bill_ids uuid[] not null default '{}',
  error_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bill_scrape_runs_status_check
    check (status in ('running', 'complete', 'failed')),
  constraint bill_scrape_runs_mode_check
    check (mode in ('sync', 'resolutions_backfill'))
);

comment on table bill_scrape_runs is
  'One row per bills list-scan sync; last complete row is the nightly watermark.';

create index if not exists bill_scrape_runs_status_started_idx
  on bill_scrape_runs (status, started_at desc);

alter table bill_scrape_runs enable row level security;

create trigger bill_scrape_runs_set_updated_at
  before update on bill_scrape_runs
  for each row execute function bill_tracker_set_updated_at();
