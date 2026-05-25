-- Add starred column to projects table
ALTER TABLE public.projects ADD COLUMN starred boolean NOT NULL DEFAULT false;