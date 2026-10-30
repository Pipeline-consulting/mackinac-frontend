-- PIP-1351. refresh_occurred_last_actions() cleared a bill whose every
-- history date was still ahead by setting last_action and last_action_at
-- to null. Comparing null to a date is not true in Postgres, so the
-- promotion update never selected that row again. When the journal day
-- arrived, an unchanged page was skipped by content hash and the bill
-- stayed under No date.
--
-- Promote a cleared bill once a history row is dated on or before today
-- in America/Detroit. Require both fields to be null. A bare
-- last_action_at is null would also rewrite historical bills whose last
-- line has no parseable date while last_action still holds that line.
--
-- 20261030140000 already ran. This replaces the function. Applying it
-- runs the update once. Do not run it by hand outside the migration.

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
      or (b.last_action_at is null and b.last_action is null)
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
