-- Store project-chat output style snapshots for deterministic task execution.
ALTER TABLE public.tasks
ADD COLUMN IF NOT EXISTS output_instructions TEXT;

ALTER TABLE public.tasks
ADD COLUMN IF NOT EXISTS document_prompt_template_id TEXT;
