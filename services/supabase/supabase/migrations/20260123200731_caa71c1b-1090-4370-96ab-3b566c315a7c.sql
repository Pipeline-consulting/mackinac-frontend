-- Create meeting_question_templates table for configurable question sets
CREATE TABLE public.meeting_question_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_type text UNIQUE NOT NULL,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_default boolean DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Create meeting_events table for calendar events
CREATE TABLE public.meeting_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  donor_name text,
  meeting_type text,
  scheduled_at timestamp with time zone NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60,
  status text NOT NULL DEFAULT 'scheduled',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Add meeting_event_id to meeting_notes for linking
ALTER TABLE public.meeting_notes 
ADD COLUMN IF NOT EXISTS meeting_event_id uuid REFERENCES public.meeting_events(id) ON DELETE SET NULL;

-- Enable RLS on new tables
ALTER TABLE public.meeting_question_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_events ENABLE ROW LEVEL SECURITY;

-- RLS for meeting_question_templates: All authenticated can read, only admins can modify
CREATE POLICY "Anyone can view question templates"
ON public.meeting_question_templates
FOR SELECT
USING (true);

CREATE POLICY "Admins can insert question templates"
ON public.meeting_question_templates
FOR INSERT
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update question templates"
ON public.meeting_question_templates
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete question templates"
ON public.meeting_question_templates
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS for meeting_events: Users can manage their own, admins can view all
CREATE POLICY "Users can view their own events"
ON public.meeting_events
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all events"
ON public.meeting_events
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can create their own events"
ON public.meeting_events
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own events"
ON public.meeting_events
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own events"
ON public.meeting_events
FOR DELETE
USING (auth.uid() = user_id);

-- Add admin read access to meeting_notes for the review tab
CREATE POLICY "Admins can view all meeting notes"
ON public.meeting_notes
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create triggers for updated_at
CREATE TRIGGER update_meeting_question_templates_updated_at
BEFORE UPDATE ON public.meeting_question_templates
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_meeting_events_updated_at
BEFORE UPDATE ON public.meeting_events
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default question templates
INSERT INTO public.meeting_question_templates (meeting_type, questions, is_default) VALUES
('Capital Campaign Update', '["What was discussed about the campaign progress?", "Were there any concerns raised?", "What are the next steps?", "Any follow-up items needed?"]'::jsonb, false),
('Estate Planning Discussion', '["What estate planning topics were covered?", "Were any documents discussed?", "What action items were identified?", "Any professional referrals needed?"]'::jsonb, false),
('Annual Giving Review', '["What giving patterns were discussed?", "Any changes to giving planned?", "Were recognition opportunities mentioned?", "What follow-up is needed?"]'::jsonb, false),
('General Meeting', '["What was the main topic of discussion?", "Were there any action items?", "What follow-up is needed?"]'::jsonb, true);