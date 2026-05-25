-- =============================================
-- PROJECTS TABLES MIGRATION
-- =============================================

-- 1. Create projects table
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Create project_notes table
CREATE TABLE public.project_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Create project_documents table
CREATE TABLE public.project_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  content TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  word_count INTEGER DEFAULT 0,
  current_version_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. Create project_document_versions table
CREATE TABLE public.project_document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  content TEXT NOT NULL,
  change_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. Create project_document_messages table
CREATE TABLE public.project_document_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.project_documents(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 6. Create project_linked_documents table
CREATE TABLE public.project_linked_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  doc_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  title TEXT NOT NULL,
  section_number TEXT,
  rule_start TEXT,
  rule_end TEXT,
  description TEXT,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 7. Create project_links table
CREATE TABLE public.project_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  archive_id UUID REFERENCES public.url_archives(id) ON DELETE SET NULL,
  archive_status TEXT DEFAULT 'pending',
  added_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 8. Add UUID project_id to highlights table (keeping old TEXT column for now)
ALTER TABLE public.highlights 
  ADD COLUMN project_uuid UUID REFERENCES public.projects(id) ON DELETE SET NULL;

-- =============================================
-- ENABLE ROW LEVEL SECURITY
-- =============================================

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_document_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_linked_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_links ENABLE ROW LEVEL SECURITY;

-- =============================================
-- RLS POLICIES FOR PROJECTS
-- =============================================

CREATE POLICY "Users can view their own projects"
  ON public.projects FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own projects"
  ON public.projects FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own projects"
  ON public.projects FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own projects"
  ON public.projects FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES FOR PROJECT_NOTES
-- =============================================

CREATE POLICY "Users can view their own notes"
  ON public.project_notes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own notes"
  ON public.project_notes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own notes"
  ON public.project_notes FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notes"
  ON public.project_notes FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES FOR PROJECT_DOCUMENTS
-- =============================================

CREATE POLICY "Users can view their own documents"
  ON public.project_documents FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own documents"
  ON public.project_documents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own documents"
  ON public.project_documents FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own documents"
  ON public.project_documents FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES FOR PROJECT_DOCUMENT_VERSIONS
-- =============================================

CREATE POLICY "Users can view versions of their documents"
  ON public.project_document_versions FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.project_documents 
    WHERE project_documents.id = project_document_versions.document_id 
    AND project_documents.user_id = auth.uid()
  ));

CREATE POLICY "Users can create versions for their documents"
  ON public.project_document_versions FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.project_documents 
    WHERE project_documents.id = project_document_versions.document_id 
    AND project_documents.user_id = auth.uid()
  ));

CREATE POLICY "Users can delete versions of their documents"
  ON public.project_document_versions FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM public.project_documents 
    WHERE project_documents.id = project_document_versions.document_id 
    AND project_documents.user_id = auth.uid()
  ));

-- =============================================
-- RLS POLICIES FOR PROJECT_DOCUMENT_MESSAGES
-- =============================================

CREATE POLICY "Users can view messages of their documents"
  ON public.project_document_messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.project_documents 
    WHERE project_documents.id = project_document_messages.document_id 
    AND project_documents.user_id = auth.uid()
  ));

CREATE POLICY "Users can create messages for their documents"
  ON public.project_document_messages FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.project_documents 
    WHERE project_documents.id = project_document_messages.document_id 
    AND project_documents.user_id = auth.uid()
  ));

-- =============================================
-- RLS POLICIES FOR PROJECT_LINKED_DOCUMENTS
-- =============================================

CREATE POLICY "Users can view their own linked documents"
  ON public.project_linked_documents FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own linked documents"
  ON public.project_linked_documents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own linked documents"
  ON public.project_linked_documents FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES FOR PROJECT_LINKS
-- =============================================

CREATE POLICY "Users can view their own project links"
  ON public.project_links FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own project links"
  ON public.project_links FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own project links"
  ON public.project_links FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own project links"
  ON public.project_links FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- TRIGGERS FOR UPDATED_AT
-- =============================================

CREATE TRIGGER update_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_project_notes_updated_at
  BEFORE UPDATE ON public.project_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_project_documents_updated_at
  BEFORE UPDATE ON public.project_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================
-- INDEXES FOR PERFORMANCE
-- =============================================

CREATE INDEX idx_projects_user_id ON public.projects(user_id);
CREATE INDEX idx_project_notes_project_id ON public.project_notes(project_id);
CREATE INDEX idx_project_notes_user_id ON public.project_notes(user_id);
CREATE INDEX idx_project_documents_project_id ON public.project_documents(project_id);
CREATE INDEX idx_project_documents_user_id ON public.project_documents(user_id);
CREATE INDEX idx_project_document_versions_document_id ON public.project_document_versions(document_id);
CREATE INDEX idx_project_document_messages_document_id ON public.project_document_messages(document_id);
CREATE INDEX idx_project_linked_documents_project_id ON public.project_linked_documents(project_id);
CREATE INDEX idx_project_links_project_id ON public.project_links(project_id);
CREATE INDEX idx_highlights_project_uuid ON public.highlights(project_uuid);