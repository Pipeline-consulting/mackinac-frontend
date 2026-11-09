-- Project document chats move from Mongo to Supabase (PIP-1503, stage A2).
--
-- Mirrors Mongo document_chats (46 rows): the chat panel next to a project
-- document (DocumentChat.tsx). One row per project document; the
-- conversation stays an embedded array, as in Mongo, because it is only
-- ever read and appended whole.
--
-- document_id has no foreign key to project_documents: 8 rows point at
-- documents that were deleted, and they are copied as they are.
--
-- Same rules as 20261108120000_research_corpus_tables.sql (id = Mongo _id
-- hex, extra, mongo_shape, mongo_hash; no defaults on mirrored fields;
-- service role only).

create table public.project_document_chats (
  id text collate "C" primary key default public.gen_object_id(),
  -- The app looks a chat up by this and creates it when missing. Mongo does
  -- not enforce uniqueness; 0 duplicates on 2026-11-02.
  document_id uuid not null,
  project_id uuid,
  -- [{role, content, timestamp}]; timestamps are ISO strings, kept as strings.
  conversation jsonb,
  summary_generated boolean,
  summary text,                       -- explicit null on 14 rows
  created_at timestamptz,
  updated_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint project_document_chats_id_hex check (id ~ '^[0-9a-f]{24}$'),
  constraint project_document_chats_document_unique unique (document_id)
);

comment on table public.project_document_chats is
  'PIP-1503: mirror of Mongo document_chats -- the AI chat beside a project document. Not linked by FK (8 rows point at deleted documents).';

alter table public.project_document_chats enable row level security;
revoke all on table public.project_document_chats from anon, authenticated;
