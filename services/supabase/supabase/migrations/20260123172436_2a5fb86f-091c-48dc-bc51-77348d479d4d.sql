-- Create meeting_notes table for storing voice transcripts and answered questions
CREATE TABLE public.meeting_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  event_id text NOT NULL,
  transcript text DEFAULT '',
  answered_questions jsonb DEFAULT '[]'::jsonb,
  recording_duration integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, event_id)
);

-- Enable RLS
ALTER TABLE public.meeting_notes ENABLE ROW LEVEL SECURITY;

-- Create policy for users to manage their own meeting notes
CREATE POLICY "Users can view their own meeting notes"
  ON public.meeting_notes
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own meeting notes"
  ON public.meeting_notes
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own meeting notes"
  ON public.meeting_notes
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own meeting notes"
  ON public.meeting_notes
  FOR DELETE
  USING (auth.uid() = user_id);

-- Add trigger for updated_at
CREATE TRIGGER update_meeting_notes_updated_at
  BEFORE UPDATE ON public.meeting_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();