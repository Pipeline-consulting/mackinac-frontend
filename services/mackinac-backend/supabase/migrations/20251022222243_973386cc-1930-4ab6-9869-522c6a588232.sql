-- Create chat-attachments storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('chat-attachments', 'chat-attachments', true, 20971520);

-- Allow authenticated users to upload files
CREATE POLICY "Users can upload files"
ON storage.objects FOR INSERT 
TO authenticated
WITH CHECK (bucket_id = 'chat-attachments');

-- Allow anyone to view files (public bucket)
CREATE POLICY "Anyone can view files"
ON storage.objects FOR SELECT 
TO public
USING (bucket_id = 'chat-attachments');