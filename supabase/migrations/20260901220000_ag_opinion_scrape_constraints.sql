-- Follow-up constraints for AG opinion scrape tables (PIP-1059 review).
-- Existing live rows were checked before apply: 0 orphan run_ids,
-- backlog status is only pending_archive.

alter table ag_opinion_scrape_rows
  add constraint ag_opinion_scrape_rows_run_id_fkey
  foreign key (run_id) references ag_opinion_scrape_runs (run_id);

alter table ag_opinion_backlog
  add constraint ag_opinion_backlog_first_seen_run_id_fkey
  foreign key (first_seen_run_id) references ag_opinion_scrape_runs (run_id);

alter table ag_opinion_backlog
  add constraint ag_opinion_backlog_last_seen_run_id_fkey
  foreign key (last_seen_run_id) references ag_opinion_scrape_runs (run_id);

alter table ag_opinion_backlog drop column owner_ticket;

comment on table ag_opinion_backlog is
  'PIP-1059: AG opinions visible on michigan.gov but only reachable via the Archives of Michigan (out of scope; owned by PIP-876). Never embedded, never read by search.';

alter table ag_opinion_backlog
  add constraint ag_opinion_backlog_status_check
  check (status in ('pending_archive', 'ingested'));

create trigger ag_opinion_backlog_set_updated_at
  before update on ag_opinion_backlog
  for each row execute function handle_updated_at();
