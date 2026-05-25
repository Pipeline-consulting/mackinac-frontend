-- Create url_archives table
CREATE TABLE public.url_archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  project_id TEXT,
  original_url TEXT NOT NULL,
  title TEXT,
  description TEXT,
  author TEXT,
  published_date TEXT,
  storage_path TEXT NOT NULL,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.url_archives ENABLE ROW LEVEL SECURITY;

-- Users can create their own archives
CREATE POLICY "Users can create archives" ON public.url_archives
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can view their own archives
CREATE POLICY "Users can view own archives" ON public.url_archives
  FOR SELECT USING (auth.uid() = user_id);

-- Users can delete their own archives
CREATE POLICY "Users can delete own archives" ON public.url_archives
  FOR DELETE USING (auth.uid() = user_id);

-- Anyone can view archives by direct ID access (for public permalinks)
CREATE POLICY "Public can view archives" ON public.url_archives
  FOR SELECT USING (true);

-- Create storage bucket for archives
INSERT INTO storage.buckets (id, name, public)
VALUES ('archives', 'archives', true);

-- Storage policies for archives bucket
CREATE POLICY "Users can upload archives" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'archives' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Anyone can read archives" ON storage.objects
  FOR SELECT USING (bucket_id = 'archives');

CREATE POLICY "Users can delete own archives" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'archives' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );