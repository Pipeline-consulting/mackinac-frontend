-- Chat history moves from Mongo to Supabase (PIP-1503, stage A2).
--
-- Mirrors Mongo conversations (2,610 threads, ~12,700 messages on
-- 2026-11-02). Mongo keeps a thread as one document with embedded
-- messages[] and summaries[]; here each is a row, ordered by position.
--
--   conversations             -> chat_threads
--   conversations.messages[]  -> chat_thread_messages
--   conversations.summaries[] -> chat_thread_summaries
--
-- Unrelated to the existing agent_conversations / agent_messages /
-- message_feedback tables, which are not touched. agent_conversations stays
-- the SPA's sidebar metadata, matched by external_conversation_id =
-- chat_threads.conversation_id.
--
-- Same rules as 20261102120000_research_corpus_tables.sql (id = Mongo _id
-- hex, extra, mongo_shape, mongo_hash; no defaults on mirrored fields;
-- service role only).

create table public.chat_threads (
  id text collate "C" primary key default public.gen_object_id(),
  -- Not a uuid: 'conv_...', 'conv-...', uuids and smoke/test ids all occur.
  -- Unique only together with user_id (3 conversation_ids are shared by two
  -- users).
  conversation_id text collate "C" not null,
  -- Supabase auth user id in practice, but not always a uuid ('test_user_123').
  user_id text collate "C" not null,
  source_id text collate "C",         -- missing on 114 threads
  doc_id text collate "C",
  -- Null = key absent in Mongo (most threads predate these flags).
  web_search_enabled boolean,
  reasoning_enabled boolean,
  is_shared boolean,
  shared_at timestamptz,
  last_updated timestamptz,
  last_summarized_at timestamptz,
  -- Order kept. Null = key absent (934 threads), distinct from empty.
  fetched_ids text[],
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint chat_threads_id_hex check (id ~ '^[0-9a-f]{24}$'),
  -- The key every Mongo write upserts on (conversation_id_user_id_idx).
  -- Mongo does not enforce it; 0 duplicates on 2026-11-02.
  constraint chat_threads_conversation_user_unique unique (conversation_id, user_id)
);

comment on table public.chat_threads is
  'PIP-1503: mirror of Mongo conversations (thread level). id = Mongo _id hex; the app addresses threads by (conversation_id, user_id).';

-- Mirror the three list indexes the API ensures on Mongo (api.py startup).
create index chat_threads_user_updated_idx
  on public.chat_threads (user_id, last_updated desc);
create index chat_threads_user_source_updated_idx
  on public.chat_threads (user_id, source_id, last_updated desc);
create index chat_threads_user_source_doc_updated_idx
  on public.chat_threads (user_id, source_id, doc_id, last_updated desc);

create table public.chat_thread_messages (
  id bigint generated always as identity primary key,
  thread_id text collate "C" not null
    references public.chat_threads (id) on delete cascade,
  -- Index in the Mongo messages[] array. Agentic chat inserts at a position
  -- ($push with $position), shifting later messages, so the uniqueness check
  -- is deferred to commit.
  position integer not null,
  role text,
  content text,
  references_text text,               -- Mongo "references" (a reserved word in SQL)
  "timestamp" timestamptz,
  sources jsonb,                      -- list or null; several historical shapes
  retrieved_context text,
  -- Text of an uploaded file. 11 values contain NUL characters: stored with
  -- NULs removed, original in mongo_shape.
  file_context text,
  mode text,
  tool_trace jsonb,
  stopped boolean,
  turn_id text,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  constraint chat_thread_messages_thread_position_unique
    unique (thread_id, position) deferrable initially deferred
);

comment on table public.chat_thread_messages is
  'PIP-1503: one row per element of Mongo conversations.messages[], ordered by position.';

-- Agent conversation lookup: sources @> '[{"agent_id": ...}]'.
create index chat_thread_messages_sources_idx
  on public.chat_thread_messages using gin (sources jsonb_path_ops);

create table public.chat_thread_summaries (
  id bigint generated always as identity primary key,
  thread_id text collate "C" not null
    references public.chat_threads (id) on delete cascade,
  ordinal integer not null,           -- index in Mongo summaries[]
  summary text,
  message_start_index integer,
  message_end_index integer,
  "timestamp" timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  constraint chat_thread_summaries_thread_ordinal_unique unique (thread_id, ordinal)
);

comment on table public.chat_thread_summaries is
  'PIP-1503: one row per element of Mongo conversations.summaries[] (rolling summaries of older messages).';

alter table public.chat_threads enable row level security;
alter table public.chat_thread_messages enable row level security;
alter table public.chat_thread_summaries enable row level security;
revoke all on table public.chat_threads from anon, authenticated;
revoke all on table public.chat_thread_messages from anon, authenticated;
revoke all on table public.chat_thread_summaries from anon, authenticated;
