-- Create lovable-uploads storage bucket for email assets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'lovable-uploads',
  'lovable-uploads',
  true,
  5242880, -- 5MB limit
  ARRAY['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Public read access for lovable-uploads" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload to lovable-uploads" ON storage.objects;

-- Allow public read access
CREATE POLICY "Public read access for lovable-uploads"
ON storage.objects FOR SELECT
USING (bucket_id = 'lovable-uploads');

-- Allow authenticated users to upload
CREATE POLICY "Authenticated users can upload to lovable-uploads"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'lovable-uploads' 
  AND auth.role() = 'authenticated'
);