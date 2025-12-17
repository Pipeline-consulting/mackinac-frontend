-- Add type and additional fields to ideas table
ALTER TABLE public.ideas 
ADD COLUMN type text NOT NULL DEFAULT 'idea' CHECK (type IN ('bug', 'idea')),
ADD COLUMN screenshot_url text,
ADD COLUMN problem_statement text,
ADD COLUMN desired_outcome text;

-- Create storage bucket for feedback attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('feedback-attachments', 'feedback-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for feedback attachments
CREATE POLICY "Users can upload feedback attachments"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'feedback-attachments' AND auth.uid() IS NOT NULL);

CREATE POLICY "Users can view feedback attachments"
ON storage.objects FOR SELECT
USING (bucket_id = 'feedback-attachments');

CREATE POLICY "Users can delete own feedback attachments"
ON storage.objects FOR DELETE
USING (bucket_id = 'feedback-attachments' AND auth.uid()::text = (storage.foldername(name))[1]);