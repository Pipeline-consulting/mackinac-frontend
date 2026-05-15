-- =============================================
-- PROJECT SHARING
-- =============================================

-- =============================================
-- project_members TABLE
-- (must exist before is_project_member function)
-- =============================================

CREATE TABLE public.project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  added_by UUID NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (project_id, user_id)
);

CREATE INDEX idx_project_members_project_id ON public.project_members(project_id);
CREATE INDEX idx_project_members_user_id ON public.project_members(user_id);

-- Helper function: returns true if user is owner OR explicit member
CREATE OR REPLACE FUNCTION public.is_project_member(_user_id UUID, _project_id UUID)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM projects WHERE id = _project_id AND user_id = _user_id)
  OR EXISTS (SELECT 1 FROM project_members WHERE project_id = _project_id AND user_id = _user_id)
$$;

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Project members can view membership"
  ON public.project_members FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project owners can add members"
  ON public.project_members FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM projects WHERE id = project_id AND user_id = auth.uid()));

CREATE POLICY "Project owners can remove members"
  ON public.project_members FOR DELETE
  USING (EXISTS (SELECT 1 FROM projects WHERE id = project_id AND user_id = auth.uid()));

-- =============================================
-- PROFILES VISIBILITY
-- =============================================

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can view all profiles" ON public.profiles;

CREATE POLICY "Authenticated users can view all profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

-- =============================================
-- PROJECTS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own projects" ON public.projects;

CREATE POLICY "Users can view accessible projects"
  ON public.projects FOR SELECT
  USING (is_project_member(auth.uid(), id));

-- =============================================
-- PROJECT_DOCUMENTS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own documents" ON public.project_documents;
DROP POLICY IF EXISTS "Users can create their own documents" ON public.project_documents;
DROP POLICY IF EXISTS "Users can update their own documents" ON public.project_documents;
DROP POLICY IF EXISTS "Users can delete their own documents" ON public.project_documents;

CREATE POLICY "Project members can view documents"
  ON public.project_documents FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create documents"
  ON public.project_documents FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

CREATE POLICY "Project members can update documents"
  ON public.project_documents FOR UPDATE
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can delete documents"
  ON public.project_documents FOR DELETE
  USING (is_project_member(auth.uid(), project_id));

-- =============================================
-- PROJECT_DOCUMENT_VERSIONS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view versions of their documents" ON public.project_document_versions;
DROP POLICY IF EXISTS "Users can create versions for their documents" ON public.project_document_versions;
DROP POLICY IF EXISTS "Users can delete versions of their documents" ON public.project_document_versions;

CREATE POLICY "Project members can view document versions"
  ON public.project_document_versions FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.project_documents pd
    WHERE pd.id = project_document_versions.document_id
    AND is_project_member(auth.uid(), pd.project_id)
  ));

CREATE POLICY "Project members can create document versions"
  ON public.project_document_versions FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.project_documents pd
    WHERE pd.id = project_document_versions.document_id
    AND is_project_member(auth.uid(), pd.project_id)
  ));

CREATE POLICY "Project members can delete document versions"
  ON public.project_document_versions FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM public.project_documents pd
    WHERE pd.id = project_document_versions.document_id
    AND is_project_member(auth.uid(), pd.project_id)
  ));

-- =============================================
-- PROJECT_DOCUMENT_MESSAGES RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view messages of their documents" ON public.project_document_messages;
DROP POLICY IF EXISTS "Users can create messages for their documents" ON public.project_document_messages;

CREATE POLICY "Project members can view document messages"
  ON public.project_document_messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.project_documents pd
    WHERE pd.id = project_document_messages.document_id
    AND is_project_member(auth.uid(), pd.project_id)
  ));

CREATE POLICY "Project members can create document messages"
  ON public.project_document_messages FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.project_documents pd
    WHERE pd.id = project_document_messages.document_id
    AND is_project_member(auth.uid(), pd.project_id)
  ));

-- =============================================
-- PROJECT_NOTES RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own notes" ON public.project_notes;
DROP POLICY IF EXISTS "Users can create their own notes" ON public.project_notes;
DROP POLICY IF EXISTS "Users can update their own notes" ON public.project_notes;
DROP POLICY IF EXISTS "Users can delete their own notes" ON public.project_notes;

CREATE POLICY "Project members can view notes"
  ON public.project_notes FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create notes"
  ON public.project_notes FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

CREATE POLICY "Project members can update notes"
  ON public.project_notes FOR UPDATE
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can delete notes"
  ON public.project_notes FOR DELETE
  USING (is_project_member(auth.uid(), project_id));

-- =============================================
-- PROJECT_LINKED_DOCUMENTS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own linked documents" ON public.project_linked_documents;
DROP POLICY IF EXISTS "Users can create their own linked documents" ON public.project_linked_documents;
DROP POLICY IF EXISTS "Users can delete their own linked documents" ON public.project_linked_documents;

CREATE POLICY "Project members can view linked documents"
  ON public.project_linked_documents FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create linked documents"
  ON public.project_linked_documents FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

CREATE POLICY "Project members can delete linked documents"
  ON public.project_linked_documents FOR DELETE
  USING (is_project_member(auth.uid(), project_id));

-- =============================================
-- PROJECT_LINKS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own project links" ON public.project_links;
DROP POLICY IF EXISTS "Users can create their own project links" ON public.project_links;
DROP POLICY IF EXISTS "Users can update their own project links" ON public.project_links;
DROP POLICY IF EXISTS "Users can delete their own project links" ON public.project_links;

CREATE POLICY "Project members can view project links"
  ON public.project_links FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create project links"
  ON public.project_links FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

CREATE POLICY "Project members can update project links"
  ON public.project_links FOR UPDATE
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can delete project links"
  ON public.project_links FOR DELETE
  USING (is_project_member(auth.uid(), project_id));

-- =============================================
-- TASKS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can create their own tasks" ON public.tasks;
DROP POLICY IF EXISTS "Users can update their own tasks" ON public.tasks;

CREATE POLICY "Project members can view tasks"
  ON public.tasks FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create tasks"
  ON public.tasks FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

CREATE POLICY "Project members can update tasks"
  ON public.tasks FOR UPDATE
  USING (is_project_member(auth.uid(), project_id));

-- =============================================
-- TASK_RUNS RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own task runs" ON public.task_runs;
DROP POLICY IF EXISTS "Users can create their own task runs" ON public.task_runs;

CREATE POLICY "Project members can view task runs"
  ON public.task_runs FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create task runs"
  ON public.task_runs FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

-- =============================================
-- TASK_OUTCOMES RLS
-- =============================================

DROP POLICY IF EXISTS "Users can view their own task outcomes" ON public.task_outcomes;
DROP POLICY IF EXISTS "Users can create their own task outcomes" ON public.task_outcomes;
DROP POLICY IF EXISTS "Users can update their own task outcomes" ON public.task_outcomes;

CREATE POLICY "Project members can view task outcomes"
  ON public.task_outcomes FOR SELECT
  USING (is_project_member(auth.uid(), project_id));

CREATE POLICY "Project members can create task outcomes"
  ON public.task_outcomes FOR INSERT
  WITH CHECK (is_project_member(auth.uid(), project_id) AND auth.uid() = user_id);

CREATE POLICY "Project members can update task outcomes"
  ON public.task_outcomes FOR UPDATE
  USING (is_project_member(auth.uid(), project_id));

-- =============================================
-- HIGHLIGHTS RLS (extend SELECT to include project members)
-- =============================================

DROP POLICY IF EXISTS "Users can view their own highlights" ON public.highlights;

CREATE POLICY "Users can view accessible highlights"
  ON public.highlights FOR SELECT
  USING (
    auth.uid() = user_id
    OR (project_uuid IS NOT NULL AND is_project_member(auth.uid(), project_uuid))
  );
