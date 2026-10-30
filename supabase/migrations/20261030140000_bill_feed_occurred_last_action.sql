-- PIP-1351. The legislature prints a history line before its journal day.
-- bills.last_action_at was that last line, so Newest First grouped a bill
-- under a date that had not arrived. History rows stay as published.
-- The stored last action is the newest row dated on or before today in
-- America/Detroit. A later line is still in bill_status_history.
--
-- The bills sync calls this at the end of every successful run. Unchanged
-- pages are skipped by content hash, so without this call a date that
-- arrives would never replace the older stored action.
-- Applying this migration runs the update once. Do not run it by hand
-- outside the migration.

create or replace function public.refresh_occurred_last_actions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (timezone('America/Detroit', now()))::date;
  promoted integer := 0;
  cleared integer := 0;
begin
  with latest as (
    select distinct on (bill_id)
      bill_id,
      action_date as latest_date
    from public.bill_status_history
    where action_date is not null
    order by bill_id, action_date desc
  ),
  occurred as (
    select distinct on (bill_id)
      bill_id,
      action,
      action_date
    from public.bill_status_history
    where action_date is not null
      and action_date <= v_today
    order by bill_id, action_date desc, sequence desc nulls last
  )
  update public.bills b
  set last_action = occurred.action,
      last_action_at = occurred.action_date
  from occurred
  join latest using (bill_id)
  where b.id = occurred.bill_id
    and (
      b.last_action_at > v_today
      or (
        latest.latest_date <= v_today
        and b.last_action_at < latest.latest_date
      )
    );
  get diagnostics promoted = row_count;

  -- A bill whose every history date is still ahead has no occurred action.
  -- Null keeps it out of a future date group.
  update public.bills b
  set last_action = null,
      last_action_at = null
  where b.last_action_at > v_today
    and not exists (
      select 1
      from public.bill_status_history h
      where h.bill_id = b.id
        and h.action_date is not null
        and h.action_date <= v_today
    );
  get diagnostics cleared = row_count;

  return promoted + cleared;
end;
$$;

revoke all on function public.refresh_occurred_last_actions() from public, anon, authenticated;
grant execute on function public.refresh_occurred_last_actions() to service_role;

select public.refresh_occurred_last_actions();
