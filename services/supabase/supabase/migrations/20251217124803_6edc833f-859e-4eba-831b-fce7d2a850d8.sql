-- Add setup_completed column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS setup_completed boolean DEFAULT false;

-- Set existing users as completed (they're already active)
UPDATE public.profiles SET setup_completed = true WHERE id IS NOT NULL;