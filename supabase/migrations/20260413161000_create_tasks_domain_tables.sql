-- =============================================
-- TASKS DOMAIN TABLES (MAK-40 / MAK-48)
-- Non-destructive: new tables only
-- =============================================

-- 1) Tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('document', 'resource_finder')),
  prompt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  is_recurring BOOLEAN NOT NULL DEFAULT false,
  recurrence TEXT CHECK (recurrence IN ('daily', 'weekly', 'monthly')),
  next_run_at TIMESTAMPTZ,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2) Task runs
CREATE TABLE IF NOT EXISTS public.task_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3) Task outcomes
CREATE TABLE IF NOT EXISTS public.task_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_run_id UUID NOT NULL REFERENCES public.task_runs(id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID,
  input_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  summary TEXT NOT NULL DEFAULT '',
  document_payload JSONB,
  resources_payload JSONB,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4) Assistant sessions (context-aware key)
CREATE TABLE IF NOT EXISTS public.assistant_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  opened_document_id UUID NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  conversation_id TEXT,
  context_pointer JSONB,
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- =============================================
-- INDEXES
-- =============================================
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON public.tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_next_run_at ON public.tasks(next_run_at);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON public.tasks(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_task_runs_project_id ON public.task_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_task_runs_task_id ON public.task_runs(task_id);
CREATE INDEX IF NOT EXISTS idx_task_runs_status ON public.task_runs(status);
CREATE INDEX IF NOT EXISTS idx_task_runs_created_at ON public.task_runs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_task_outcomes_project_id ON public.task_outcomes(project_id);
CREATE INDEX IF NOT EXISTS idx_task_outcomes_task_id ON public.task_outcomes(task_id);
CREATE INDEX IF NOT EXISTS idx_task_outcomes_task_run_id ON public.task_outcomes(task_run_id);
CREATE INDEX IF NOT EXISTS idx_task_outcomes_status ON public.task_outcomes(status);
CREATE INDEX IF NOT EXISTS idx_task_outcomes_created_at ON public.task_outcomes(created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_assistant_sessions_user_project_document
  ON public.assistant_sessions(user_id, project_id, opened_document_id);
CREATE INDEX IF NOT EXISTS idx_assistant_sessions_project_id ON public.assistant_sessions(project_id);
CREATE INDEX IF NOT EXISTS idx_assistant_sessions_last_active_at ON public.assistant_sessions(last_active_at DESC);

-- =============================================
-- RLS
-- =============================================
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_outcomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tasks' AND policyname = 'Users can view their own tasks'
  ) THEN
    CREATE POLICY "Users can view their own tasks"
      ON public.tasks FOR SELECT USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tasks' AND policyname = 'Users can create their own tasks'
  ) THEN
    CREATE POLICY "Users can create their own tasks"
      ON public.tasks FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'tasks' AND policyname = 'Users can update their own tasks'
  ) THEN
    CREATE POLICY "Users can update their own tasks"
      ON public.tasks FOR UPDATE USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'task_runs' AND policyname = 'Users can view their own task runs'
  ) THEN
    CREATE POLICY "Users can view their own task runs"
      ON public.task_runs FOR SELECT USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'task_runs' AND policyname = 'Users can create their own task runs'
  ) THEN
    CREATE POLICY "Users can create their own task runs"
      ON public.task_runs FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'task_outcomes' AND policyname = 'Users can view their own task outcomes'
  ) THEN
    CREATE POLICY "Users can view their own task outcomes"
      ON public.task_outcomes FOR SELECT USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'task_outcomes' AND policyname = 'Users can create their own task outcomes'
  ) THEN
    CREATE POLICY "Users can create their own task outcomes"
      ON public.task_outcomes FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'task_outcomes' AND policyname = 'Users can update their own task outcomes'
  ) THEN
    CREATE POLICY "Users can update their own task outcomes"
      ON public.task_outcomes FOR UPDATE USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'assistant_sessions' AND policyname = 'Users can view their own assistant sessions'
  ) THEN
    CREATE POLICY "Users can view their own assistant sessions"
      ON public.assistant_sessions FOR SELECT USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'assistant_sessions' AND policyname = 'Users can create their own assistant sessions'
  ) THEN
    CREATE POLICY "Users can create their own assistant sessions"
      ON public.assistant_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'assistant_sessions' AND policyname = 'Users can update their own assistant sessions'
  ) THEN
    CREATE POLICY "Users can update their own assistant sessions"
      ON public.assistant_sessions FOR UPDATE USING (auth.uid() = user_id);
  END IF;
END $$;

-- =============================================
-- updated_at triggers
-- =============================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_tasks_updated_at') THEN
    CREATE TRIGGER update_tasks_updated_at
      BEFORE UPDATE ON public.tasks
      FOR EACH ROW
      EXECUTE FUNCTION public.update_updated_at_column();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_task_runs_updated_at') THEN
    CREATE TRIGGER update_task_runs_updated_at
      BEFORE UPDATE ON public.task_runs
      FOR EACH ROW
      EXECUTE FUNCTION public.update_updated_at_column();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_task_outcomes_updated_at') THEN
    CREATE TRIGGER update_task_outcomes_updated_at
      BEFORE UPDATE ON public.task_outcomes
      FOR EACH ROW
      EXECUTE FUNCTION public.update_updated_at_column();
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_assistant_sessions_updated_at') THEN
    CREATE TRIGGER update_assistant_sessions_updated_at
      BEFORE UPDATE ON public.assistant_sessions
      FOR EACH ROW
      EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END $$;

