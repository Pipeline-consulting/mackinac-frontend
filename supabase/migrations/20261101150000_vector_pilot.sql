-- Empty table for the Pinecone vs pgvector trial.
--
-- This file creates no rows and does not alter any existing table.
-- The 10,000 vectors are copied later, from Pinecone, into this table.
--
-- Our embeddings are 3,072 numbers (text-embedding-3-large, cosine).
-- A normal pgvector index stops at 2,000 numbers. The halfvec index
-- below is the supported way to index 3,072 numbers (pgvector 0.7+).
-- The column itself keeps the full numbers. The index stores a
-- compact copy of those same numbers.
--
-- Locked like bill_document_search: the public website key cannot
-- read this table. The backend service role can.

create extension if not exists vector with schema extensions;

-- vector, halfvec, and halfvec_cosine_ops live in the extensions schema.
set search_path = public, extensions;

create table if not exists public.vector_pilot (
  id text primary key,
  -- Pinecone namespace. The main library uses an empty string.
  namespace text not null default '',
  embedding vector(3072) not null,
  content text,
  -- Remaining Pinecone metadata (source, act year, bill type, and so on).
  metadata jsonb not null default '{}'::jsonb,
  loaded_at timestamptz not null default now()
);

create index if not exists vector_pilot_namespace_idx
  on public.vector_pilot (namespace);

create index if not exists vector_pilot_embedding_hnsw_idx
  on public.vector_pilot
  using hnsw ((embedding::halfvec(3072)) halfvec_cosine_ops);

-- Service role only. No policies, so anon and authenticated cannot read.
alter table public.vector_pilot enable row level security;
revoke all on table public.vector_pilot from anon, authenticated;
grant all on table public.vector_pilot to service_role;
