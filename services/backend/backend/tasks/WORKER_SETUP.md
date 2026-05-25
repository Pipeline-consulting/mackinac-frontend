# Tasks Worker Setup

This project now supports a dedicated tasks worker service for CrewAI execution.

## What this does

- Main API (`backend/api.py`) persists task/run state in Supabase.
- On `POST /projects/{project_id}/tasks/{task_id}/run`, the API dispatches to worker:
  - `POST {TASKS_WORKER_URL}/worker/task-runs/execute`
- Worker executes the run and writes outcomes/statuses back to Supabase.

## Environment variables

Set these in the main API service:

- `TASKS_WORKER_URL` (example: `http://localhost:8010`)
- `TASKS_SCHEDULER_SECRET` — long random string. Must match the
  `app.tasks_scheduler_secret` database setting used by the Supabase
  pg_cron job (see "Recurring scheduler" below). Required for recurring
  tasks to fire automatically.

Worker requires:

- `SUPABASE_URL`
- `SUPABASE_KEY`
- `OPENAI_API_KEY` (for web search helper and generation paths)
- any CrewAI-specific keys/config as needed

Worker-only Python dependencies are kept in `requirements.tasks_worker.txt` (separate from main API Poetry dependencies).

## Run worker service

Install worker-only dependencies in your Poetry environment first:

```bash
poetry run pip install -r requirements.tasks_worker.txt
```

Then run worker:

```bash
poetry run uvicorn backend.tasks.worker_app:app --host 0.0.0.0 --port 8010
```

## Run worker in Docker

Build image:

```bash
docker build -f Dockerfile.tasks_worker -t mackinac-tasks-worker .
```

Run container with `.env`:

```bash
docker run --rm -p 8010:8010 \
  --env-file .env \
  -e TASKS_WORKER_PORT=8010 \
  mackinac-tasks-worker
```

Run in detached mode:

```bash
docker run -d --name tasks-worker -p 8010:8010 \
  --env-file .env \
  -e TASKS_WORKER_PORT=8010 \
  mackinac-tasks-worker
```

Notes:

- Docker build installs `requirements.tasks_worker.txt` on top of main Poetry dependencies.
- `Dockerfile.tasks_worker` sets defaults for worker env vars.
- Always override secrets (`SUPABASE_KEY`, `OPENAI_API_KEY`) at runtime via environment injection.

## Health check

```bash
curl http://localhost:8010/worker/health
```

## Notes

- Keep worker dependencies isolated from main API runtime when possible.
- Main API is worker-only: if `TASKS_WORKER_URL` is missing/unreachable, runs are marked failed.

## Recurring scheduler

Recurring tasks (`is_recurring = true`) are fired by a Supabase `pg_cron`
job that runs every 30 minutes and calls:

```
POST {API_BASE_URL}/internal/tasks/due/run
Header: X-Scheduler-Secret: <shared secret>
```

The API endpoint claims due tasks (via the `claim_due_recurring_tasks`
Postgres function), creates a `task_runs` row for each, and dispatches
execution through the normal worker path. After each run finishes, the
task's `next_run_at` is advanced to the next 9:00 AM America/New_York
occurrence of its `recurrence` (`daily` / `weekly` / `monthly`).

Full setup, operations, and troubleshooting guide:
**[Wiki/RECURRING_TASKS_CONFIG.md](../../Wiki/RECURRING_TASKS_CONFIG.md)**.

### Quick smoke test

```bash
curl -X POST \
  -H "X-Scheduler-Secret: $TASKS_SCHEDULER_SECRET" \
  "$API_BASE_URL/internal/tasks/due/run"
```

Returns `{"fired": N, "task_ids": [...]}`.
