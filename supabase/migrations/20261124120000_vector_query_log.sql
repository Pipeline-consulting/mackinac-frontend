-- Temporary log of Pinecone searches, for the pgvector replay (PIP-1500).
--
-- Before chat switches from Pinecone to pgvector, we compare the two stores on
-- real searches. When the production API runs a Pinecone search (with
-- VECTOR_QUERY_LOG=on), it saves one row here in the background:
--   * the query vector
--   * the filter the feature used
--   * Pinecone's top ids and scores
-- A script run by hand (scripts/replay_vector_queries.py) later reads these
-- rows, runs the same vector and filter on pgvector, and writes a comparison
-- report to local files.
--
-- No question text and no user id are stored, only the vector, the filter and
-- result ids and scores. That is about 12 KB per row. Service role only.
--
-- Temporary: a later migration drops this table when the trial ends.

set search_path = public, extensions;

create table if not exists public.vector_query_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- Pinecone index (test-index or mcpp-position) and namespace ('' = library).
  index_name text not null,
  namespace text not null default '',
  top_k integer not null,
  -- The Pinecone filter as the feature sent it (null = no filter).
  filter jsonb,
  query_embedding extensions.vector(3072) not null,
  -- [{"id": ..., "score": ...}] in Pinecone's order. No chunk text.
  pinecone_results jsonb not null default '[]'::jsonb,
  pinecone_ms integer,
  -- Set when Pinecone rejected the query (for example a range filter on a string).
  pinecone_error text
);

comment on table public.vector_query_log is
  'PIP-1500 temporary: Pinecone searches logged by the API for the pgvector replay comparison. No question text. Drop after the trial.';

create index if not exists vector_query_log_created_at_idx
  on public.vector_query_log (created_at);

alter table public.vector_query_log enable row level security;
revoke all on table public.vector_query_log from anon, authenticated;
grant all on table public.vector_query_log to service_role;
grant usage, select on sequence public.vector_query_log_id_seq to service_role;
