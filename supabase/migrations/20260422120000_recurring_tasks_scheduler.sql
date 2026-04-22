-- =============================================
-- RECURRING TASKS SCHEDULER
-- Adds an atomic claim function for due recurring tasks and a pg_cron
-- job that calls the FastAPI backend every 30 minutes via pg_net.
--
-- Pre-deploy setup (once, in the Supabase SQL editor):
--   ALTER DATABASE postgres SET app.tasks_due_url =
--     'https://<your-api-host>/internal/tasks/due/run';
--   ALTER DATABASE postgres SET app.tasks_scheduler_secret =
--     '<long random string matching TASKS_SCHEDULER_SECRET on the API>';
-- =============================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ---------------------------------------------
-- Atomic claim: pick due recurring tasks, clear next_run_at,
-- return identifiers so the API can fan out task_runs.
-- SKIP LOCKED ensures two concurrent ticks cannot double-fire a row.
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_due_recurring_tasks(p_limit int)
RETURNS TABLE (
  id UUID,
  project_id UUID,
  user_id UUID,
  recurrence TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT t.id
    FROM public.tasks t
    WHERE t.is_recurring = true
      AND t.next_run_at IS NOT NULL
      AND t.next_run_at <= now()
    ORDER BY t.next_run_at
    LIMIT GREATEST(p_limit, 0)
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.tasks t
  SET next_run_at = NULL,
      updated_at = now()
  FROM due
  WHERE t.id = due.id
  RETURNING t.id, t.project_id, t.user_id, t.recurrence;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_recurring_tasks(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_due_recurring_tasks(int) TO service_role;

-- ---------------------------------------------
-- Remove any previous schedule with the same name so re-running the
-- migration is idempotent.
-- ---------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'run-due-tasks'
  ) THEN
    PERFORM cron.unschedule('run-due-tasks');
  END IF;
END $$;

-- ---------------------------------------------
-- Every 30 minutes, POST to the FastAPI scheduler endpoint with the
-- shared secret header. Both URL and secret are read from database
-- settings so the migration does not hard-code environment values.
-- ---------------------------------------------
SELECT cron.schedule(
  'run-due-tasks',
  '*/30 * * * *',
  $cron$
  SELECT net.http_post(
    url := current_setting('app.tasks_due_url', true),
    headers := jsonb_build_object(
      'X-Scheduler-Secret', current_setting('app.tasks_scheduler_secret', true),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  WHERE current_setting('app.tasks_due_url', true) IS NOT NULL
    AND current_setting('app.tasks_due_url', true) <> '';
  $cron$
);
