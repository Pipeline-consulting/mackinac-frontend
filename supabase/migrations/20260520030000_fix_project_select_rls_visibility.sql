-- Fix project creation failures with `return=representation` (`?select=*`) under RLS.
-- PostgREST must be able to SELECT the inserted row after INSERT.
-- This migration guarantees owner visibility and (when available) keeps member visibility.

-- =========================
-- PROJECTS
-- =========================
DROP POLICY IF EXISTS "Users can view their own projects" ON public.projects;
DROP POLICY IF EXISTS "Users can view accessible projects" ON public.projects;

DO $$
BEGIN
  IF to_regprocedure('public.is_project_member(uuid,uuid)') IS NOT NULL THEN
    EXECUTE $policy$
      CREATE POLICY "Users can view accessible projects"
      ON public.projects
      FOR SELECT
      USING (
        auth.uid() = user_id
        OR is_project_member(auth.uid(), id)
      )
    $policy$;
  ELSE
    EXECUTE $policy$
      CREATE POLICY "Users can view their own projects"
      ON public.projects
      FOR SELECT
      USING (auth.uid() = user_id)
    $policy$;
  END IF;
END $$;

-- =========================
-- PROJECT DOCUMENTS
-- =========================
DROP POLICY IF EXISTS "Users can view their own documents" ON public.project_documents;
DROP POLICY IF EXISTS "Users can view accessible project documents" ON public.project_documents;

DO $$
BEGIN
  IF to_regprocedure('public.is_project_member(uuid,uuid)') IS NOT NULL THEN
    EXECUTE $policy$
      CREATE POLICY "Users can view accessible project documents"
      ON public.project_documents
      FOR SELECT
      USING (
        auth.uid() = user_id
        OR is_project_member(auth.uid(), project_id)
      )
    $policy$;
  ELSE
    EXECUTE $policy$
      CREATE POLICY "Users can view their own documents"
      ON public.project_documents
      FOR SELECT
      USING (auth.uid() = user_id)
    $policy$;
  END IF;
END $$;

-- =========================
-- PROJECT NOTES
-- =========================
DROP POLICY IF EXISTS "Users can view their own notes" ON public.project_notes;
DROP POLICY IF EXISTS "Users can view accessible project notes" ON public.project_notes;

DO $$
BEGIN
  IF to_regprocedure('public.is_project_member(uuid,uuid)') IS NOT NULL THEN
    EXECUTE $policy$
      CREATE POLICY "Users can view accessible project notes"
      ON public.project_notes
      FOR SELECT
      USING (
        auth.uid() = user_id
        OR is_project_member(auth.uid(), project_id)
      )
    $policy$;
  ELSE
    EXECUTE $policy$
      CREATE POLICY "Users can view their own notes"
      ON public.project_notes
      FOR SELECT
      USING (auth.uid() = user_id)
    $policy$;
  END IF;
END $$;

-- =========================
-- PROJECT LINKS
-- =========================
DROP POLICY IF EXISTS "Users can view their own project links" ON public.project_links;
DROP POLICY IF EXISTS "Users can view accessible project links" ON public.project_links;

DO $$
BEGIN
  IF to_regprocedure('public.is_project_member(uuid,uuid)') IS NOT NULL THEN
    EXECUTE $policy$
      CREATE POLICY "Users can view accessible project links"
      ON public.project_links
      FOR SELECT
      USING (
        auth.uid() = user_id
        OR is_project_member(auth.uid(), project_id)
      )
    $policy$;
  ELSE
    EXECUTE $policy$
      CREATE POLICY "Users can view their own project links"
      ON public.project_links
      FOR SELECT
      USING (auth.uid() = user_id)
    $policy$;
  END IF;
END $$;

-- =========================
-- LINKED DOCUMENTS
-- =========================
DROP POLICY IF EXISTS "Users can view their own linked documents" ON public.project_linked_documents;
DROP POLICY IF EXISTS "Users can view accessible linked documents" ON public.project_linked_documents;

DO $$
BEGIN
  IF to_regprocedure('public.is_project_member(uuid,uuid)') IS NOT NULL THEN
    EXECUTE $policy$
      CREATE POLICY "Users can view accessible linked documents"
      ON public.project_linked_documents
      FOR SELECT
      USING (
        auth.uid() = user_id
        OR is_project_member(auth.uid(), project_id)
      )
    $policy$;
  ELSE
    EXECUTE $policy$
      CREATE POLICY "Users can view their own linked documents"
      ON public.project_linked_documents
      FOR SELECT
      USING (auth.uid() = user_id)
    $policy$;
  END IF;
END $$;
