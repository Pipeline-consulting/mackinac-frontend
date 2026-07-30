-- PIP-294: allow linking an entire MCL chapter or Public Act as one resource
ALTER TABLE public.project_linked_documents
  ALTER COLUMN doc_id DROP NOT NULL;

ALTER TABLE public.project_linked_documents
  ADD COLUMN link_scope text NOT NULL DEFAULT 'section',
  ADD COLUMN chapter text,
  ADD COLUMN act_name text,
  ADD COLUMN section_count integer;

ALTER TABLE public.project_linked_documents
  ADD CONSTRAINT project_linked_documents_link_scope_check
  CHECK (link_scope IN ('section', 'chapter', 'act'));

ALTER TABLE public.project_linked_documents
  ADD CONSTRAINT project_linked_documents_scope_fields_check
  CHECK (
    (link_scope = 'section' AND doc_id IS NOT NULL)
    OR (link_scope = 'chapter' AND chapter IS NOT NULL)
    OR (link_scope = 'act' AND chapter IS NOT NULL AND act_name IS NOT NULL)
  );
