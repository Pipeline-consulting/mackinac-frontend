-- Add cover_image_url column to projects table
ALTER TABLE public.projects 
ADD COLUMN cover_image_url text DEFAULT NULL;

-- Create storage bucket for project covers
INSERT INTO storage.buckets (id, name, public)
VALUES ('project-covers', 'project-covers', true)
ON CONFLICT (id) DO NOTHING;

-- Create storage policies for project covers
CREATE POLICY "Users can upload their own project covers"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'project-covers' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own project covers"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'project-covers' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own project covers"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'project-covers' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Anyone can view project covers"
ON storage.objects FOR SELECT
USING (bucket_id = 'project-covers');