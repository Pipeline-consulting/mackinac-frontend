-- PIP-1128: on-demand new-bill checks share bill_scrape_runs with the
-- twice-daily sync. Service role writes. The SPA reads through the Research API.
-- Apply before deploying the scraper or API that writes these columns.

alter table bill_scrape_runs drop constraint if exists bill_scrape_runs_status_check;
alter table bill_scrape_runs add constraint bill_scrape_runs_status_check
  check (status in ('queued', 'running', 'complete', 'failed', 'skipped'));

alter table bill_scrape_runs drop constraint if exists bill_scrape_runs_mode_check;
alter table bill_scrape_runs add constraint bill_scrape_runs_mode_check
  check (mode in ('sync', 'resolutions_backfill', 'new_only'));

alter table bill_scrape_runs
  add column if not exists trigger text not null default 'schedule',
  add column if not exists requested_by uuid references public.profiles (id) on delete set null,
  add column if not exists phase text,
  add column if not exists found jsonb not null default '[]'::jsonb;

alter table bill_scrape_runs drop constraint if exists bill_scrape_runs_trigger_check;
alter table bill_scrape_runs add constraint bill_scrape_runs_trigger_check
  check (trigger in ('schedule', 'manual'));

comment on table bill_scrape_runs is
  'One row per bills list-scan. trigger schedule is the twice-daily sync; trigger manual is the feed Check for new bills button (mode new_only).';

comment on column bill_scrape_runs.found is
  'New bills seen on the search table: source_id, bill_type, bill_number, title, result (listed, saved, failed).';

create index if not exists bill_scrape_runs_cycle_started_idx
  on bill_scrape_runs (legislative_cycle, started_at desc);
