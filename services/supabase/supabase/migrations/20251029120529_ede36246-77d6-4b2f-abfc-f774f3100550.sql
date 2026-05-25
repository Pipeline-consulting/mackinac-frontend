-- Allow public access to view files in lovable-uploads bucket
CREATE POLICY "Public Access for lovable-uploads"
ON storage.objects FOR SELECT
USING (bucket_id = 'lovable-uploads');