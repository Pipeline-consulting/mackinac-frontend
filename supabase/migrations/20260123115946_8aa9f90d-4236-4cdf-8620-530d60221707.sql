-- Create enums for highlight colors and source types
CREATE TYPE public.highlight_color AS ENUM ('green', 'blue', 'red', 'purple', 'yellow');
CREATE TYPE public.highlight_source_type AS ENUM ('document', 'conversation');

-- Create highlights table
CREATE TABLE public.highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  
  -- The highlighted content
  text text NOT NULL,
  note text DEFAULT '',
  color highlight_color NOT NULL DEFAULT 'yellow',
  tags text[] DEFAULT '{}',
  
  -- Source identification
  source_type highlight_source_type NOT NULL DEFAULT 'document',
  document_id text,
  conversation_id text,
  message_id text,
  
  -- Project association (text for now since projects aren't in Supabase yet)
  project_id text,
  
  -- Timestamps
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Add constraint to ensure proper source data
ALTER TABLE public.highlights
ADD CONSTRAINT valid_source_reference CHECK (
  (source_type = 'document' AND document_id IS NOT NULL) OR
  (source_type = 'conversation' AND conversation_id IS NOT NULL)
);

-- Indexes for common queries
CREATE INDEX idx_highlights_user_id ON public.highlights(user_id);
CREATE INDEX idx_highlights_document_id ON public.highlights(document_id) WHERE document_id IS NOT NULL;
CREATE INDEX idx_highlights_conversation_id ON public.highlights(conversation_id) WHERE conversation_id IS NOT NULL;
CREATE INDEX idx_highlights_project_id ON public.highlights(project_id) WHERE project_id IS NOT NULL;

-- Updated_at trigger
CREATE TRIGGER handle_highlights_updated_at
  BEFORE UPDATE ON public.highlights
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- Enable RLS
ALTER TABLE public.highlights ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own highlights"
  ON public.highlights FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own highlights"
  ON public.highlights FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own highlights"
  ON public.highlights FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own highlights"
  ON public.highlights FOR DELETE
  USING (auth.uid() = user_id);