# Recurring Tasks Scheduler — Setup & Operations

End-to-end setup guide for the recurring tasks feature: Supabase `pg_cron`
wakes up every 30 minutes and POSTs to the FastAPI backend, which fires
any due recurring tasks through the existing CrewAI execution path.

- Backend endpoint: [`backend/tasks/router.py` → `POST /internal/tasks/due/run`](../backend/tasks/router.py)
- Schedule SQL (one migration): [`supabase/migrations/20260422120000_recurring_tasks_scheduler.sql`](../../mackinaw-center/supabase/migrations/20260422120000_recurring_tasks_scheduler.sql)
- Schedule math (9:00 AM America/New_York, daily / weekly / monthly):
  [`backend/tasks/scheduling.py`](../backend/tasks/scheduling.py)
- Related: [`backend/tasks/WORKER_SETUP.md`](../backend/tasks/WORKER_SETUP.md)

## Architecture

```mermaid
flowchart LR
    alarm["Supabase pg_cron<br/>*/30 * * * *"] --> claim["SQL: claim_due_recurring_tasks"]
    claim --> http["pg_net HTTP POST<br/>with X-Scheduler-Secret"]
    http --> api["FastAPI<br/>POST /internal/tasks/due/run"]
    api --> run["create task_run + enqueue CrewAI"]
    run --> rollover["advance_next_run_at<br/>(next 9 AM ET)"]
    rollover -.-> db[("public.tasks.next_run_at")]
```

## One-time setup per environment

Repeat the whole checklist for each environment (staging, production). Pick
a fresh random secret per environment.

### 1. Generate a shared secret

```bash
openssl rand -hex 32
# or any UUID generator, e.g. 68153f97-cb3f-4652-babc-6314157bdb0e
```

Save this value — you will paste it in two places (Supabase Vault and
Railway env). Call it `SCHED_SECRET` below.

### 2. Apply the migration

From `mackinaw-center/`:

```bash
supabase link --project-ref <project-ref>
supabase db push --dry-run     # confirm only the new file is listed
supabase db push
```

If the dry-run lists older files that are already applied in the dashboard
(CLI history out of sync), mark them as applied first, then re-run push:

```bash
supabase migration repair --status applied \
  <version1> <version2> ...
```

### 3. Put the URL + secret in Supabase Vault

Supabase-hosted databases do **not** allow `ALTER DATABASE postgres SET app.*`
from the dashboard role (`ERROR: 42501: permission denied to set parameter`),
so the cron job reads both values from `vault.decrypted_secrets` instead.

Run **once** in the Supabase SQL editor:

```sql
-- Store values (encrypted at rest).
SELECT vault.create_secret(
  'https://<your-api-host>/internal/tasks/due/run',
  'tasks_due_url'
);
SELECT vault.create_secret(
  '<SCHED_SECRET>',
  'tasks_scheduler_secret'
);

-- Re-schedule the cron job to read from Vault.
SELECT cron.unschedule('run-due-tasks');

SELECT cron.schedule(
  'run-due-tasks',
  '*/30 * * * *',
  $cron$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tasks_due_url'),
    headers := jsonb_build_object(
      'X-Scheduler-Secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'tasks_scheduler_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $cron$
);
```

### 4. Set `TASKS_SCHEDULER_SECRET` on Railway

In the Railway dashboard for the Mackinac-Research-API service:

- Variables → New Variable
  - Key: `TASKS_SCHEDULER_SECRET`
  - Value: the same `SCHED_SECRET` you stored in Vault
- Trigger a redeploy (usually automatic).

The API rejects any call to `/internal/tasks/due/run` whose header does not
match this env var, so staging and production can use **different** secrets
without any code change.

### 5. Smoke test end-to-end

```bash
curl -i -X POST \
  -H "X-Scheduler-Secret: <SCHED_SECRET>" \
  https://<your-api-host>/internal/tasks/due/run
```

Expected responses:

| Result | Meaning |
|--------|---------|
| `200` with `{"fired": N, "task_ids": [...]}` | Working |
| `200` with `{"fired": 0, "task_ids": []}` | Working, nothing due right now |
| `401` | Secret mismatch — check env var + Vault values match |
| `500` | Check Railway logs for the API error |

### 6. Verify pg_cron actually fires

Wait for the next `:00` or `:30` of the hour, then in the SQL editor:

```sql
SELECT start_time, status, return_message
FROM cron.job_run_details
WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'run-due-tasks')
ORDER BY start_time DESC
LIMIT 5;
```

`status` should be `succeeded`. `return_message` contains the HTTP
response metadata.

## Day-to-day behavior

- When a user saves a task as recurring in the UI, the backend computes
  `next_run_at` via [`compute_next_run_at`](../backend/tasks/scheduling.py)
  — the next 9:00 AM America/New_York matching the cadence.
- Every 30 minutes, pg_cron calls `POST /internal/tasks/due/run`.
- The endpoint calls the `claim_due_recurring_tasks(p_limit)` Postgres
  function, which atomically picks up to 50 tasks whose `next_run_at <= now()`,
  clears their `next_run_at` under `FOR UPDATE SKIP LOCKED`, and returns
  them. Two concurrent ticks can never double-fire the same task.
- For each claimed task the endpoint creates a `task_runs` row, marks it
  queued, and dispatches to the worker — identical to the manual
  `POST /projects/{id}/tasks/{id}/run` code path.
- After each run (success, failure, or dispatch failure), the executor
  calls `advance_next_run_at(task_id)`, which writes the next 9 AM ET.

Because the scheduler is 30 minutes granular and the anchor is
9:00 AM ET, a daily task will fire sometime between **9:00 and 9:29
AM ET**. Tightening this is a cron schedule change only; no code change.

## Common operations

### Rotate the scheduler secret

```sql
SELECT vault.update_secret(
  (SELECT id FROM vault.secrets WHERE name = 'tasks_scheduler_secret'),
  '<NEW_SECRET>'
);
```

Then update `TASKS_SCHEDULER_SECRET` on Railway to the same new value and
redeploy. There is a brief window where old-secret calls will 401; the
next pg_cron tick will use the new value.

### Change the API URL (e.g. new domain)

```sql
SELECT vault.update_secret(
  (SELECT id FROM vault.secrets WHERE name = 'tasks_due_url'),
  'https://<new-host>/internal/tasks/due/run'
);
```

### Pause the scheduler

```sql
UPDATE cron.job SET active = false WHERE jobname = 'run-due-tasks';
```

Resume with `active = true`.

### Change cadence (e.g. every 15 minutes)

```sql
SELECT cron.alter_job(
  job_id := (SELECT jobid FROM cron.job WHERE jobname = 'run-due-tasks'),
  schedule := '*/15 * * * *'
);
```

### Manually force all due tasks to run now

```bash
curl -X POST \
  -H "X-Scheduler-Secret: $TASKS_SCHEDULER_SECRET" \
  https://<your-api-host>/internal/tasks/due/run
```

### Inspect the next fire time for every recurring task

```sql
SELECT id, name, recurrence, next_run_at, last_run_at
FROM public.tasks
WHERE is_recurring = true
ORDER BY next_run_at NULLS LAST;
```

## Troubleshooting

| Symptom | Cause & fix |
|---|---|
| `ERROR: 42501: permission denied to set parameter "app.tasks_due_url"` | You tried `ALTER DATABASE ... SET`. Supabase-hosted Postgres blocks this from the dashboard role — use Vault (step 3 above). |
| `cron.job_run_details.status = 'failed'` and `return_message` contains `connection refused` | Railway service is down or the URL in Vault is wrong. Test with `curl` first. |
| Every tick logs `401 Unauthorized` in Railway | Secret in Vault no longer matches `TASKS_SCHEDULER_SECRET` on Railway. Rotate both to the same value. |
| Tasks never fire even though they are overdue | Check (a) `SELECT active FROM cron.job WHERE jobname='run-due-tasks'` is `true`, (b) `cron.job_run_details` shows recent runs, (c) `SELECT * FROM public.tasks WHERE is_recurring AND next_run_at <= now()` returns rows. |
| `supabase db push` wants to re-apply old migrations | CLI migration history is out of sync with the dashboard-applied migrations. Use `supabase migration repair --status applied <version>` for each older file before pushing. |
| Recurring task fires once then never again | `advance_next_run_at` failed and left `next_run_at = NULL`. Either bump it manually (`UPDATE public.tasks SET next_run_at = now() WHERE id = '…'`) or toggle `is_recurring` off/on in the UI. Check the API logs for the underlying error. |

## Related code

- [`backend/tasks/scheduling.py`](../backend/tasks/scheduling.py) — `compute_next_run_at` (9 AM ET, DST-safe, month-clamp-safe)
- [`backend/tasks/repository.py`](../backend/tasks/repository.py) — `claim_due_recurring_tasks`, `advance_next_run_at`
- [`backend/tasks/router.py`](../backend/tasks/router.py) — `build_internal_tasks_router`, shared-secret auth
- [`backend/tasks/executor.py`](../backend/tasks/executor.py) — rolls `next_run_at` forward after each run
- [`backend/tasks/worker_dispatcher.py`](../backend/tasks/worker_dispatcher.py) — rolls forward on dispatch failure
- [`tests/test_tasks_scheduling.py`](../tests/test_tasks_scheduling.py) — `compute_next_run_at` unit tests (DST, leap year, month clamping)
- [`tests/test_internal_tasks_router.py`](../tests/test_internal_tasks_router.py) — endpoint auth + fan-out tests
