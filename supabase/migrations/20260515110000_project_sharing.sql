-- Project sharing. The hosted project already has this version recorded, so
-- this file does not run there again. Statements are idempotent for a fresh
-- local replay. Project SELECT policies are rewritten by the later migration
-- 20260520030000_fix_project_select_rls_visibility.sql.

CREATE TABLE IF NOT EXISTS public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  added_by uuid NOT NULL REFERENCES auth.users (id),
  added_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (project_id, user_id)
);

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_project_member(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.project_members
    WHERE user_id = _user_id
      AND project_id = _project_id
  );
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_members'
      AND policyname = 'Project members are visible to the owner and members'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Project members are visible to the owner and members"
        ON public.project_members FOR SELECT
        USING (
          auth.uid() = user_id
          OR EXISTS (
            SELECT 1 FROM public.projects
            WHERE projects.id = project_members.project_id
              AND projects.user_id = auth.uid()
          )
          OR public.is_project_member(auth.uid(), project_id)
        )
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_members'
      AND policyname = 'Project owners can add members'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Project owners can add members"
        ON public.project_members FOR INSERT
        WITH CHECK (
          EXISTS (
            SELECT 1 FROM public.projects
            WHERE projects.id = project_members.project_id
              AND projects.user_id = auth.uid()
          )
        )
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_members'
      AND policyname = 'Project owners can remove members'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Project owners can remove members"
        ON public.project_members FOR DELETE
        USING (
          EXISTS (
            SELECT 1 FROM public.projects
            WHERE projects.id = project_members.project_id
              AND projects.user_id = auth.uid()
          )
        )
    $p$;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_members TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_project_member(uuid, uuid) TO authenticated, service_role;
