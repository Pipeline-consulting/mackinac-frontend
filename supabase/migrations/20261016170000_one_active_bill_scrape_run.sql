-- One legislature scrape at a time. Two clicks, or a click overlapping the
-- 11 a.m. / 11 p.m. sync, must not both leave a queued or running row.
-- Apply fails if two such rows already exist; fail the extra one first.
-- Do not apply this from an agent. A person applies it.

create unique index if not exists bill_scrape_runs_one_active_idx
  on bill_scrape_runs ((true))
  where status in ('queued', 'running');

comment on index bill_scrape_runs_one_active_idx is
  'At most one bill_scrape_runs row may be queued or running. The Research API treats a unique violation as "a run already holds the lock" and does not redeploy.';
