-- AI configuration moves from Mongo to Supabase (PIP-1503, stage A2).
--
--   prompt_templates          -> chat_prompt_templates      (13 rows)
--   document_prompt_templates -> document_prompt_templates  (15 rows)
--   qa_questions              -> qa_questions               (0 rows)
--   agents                    -> research_agents            (5 rows)
--   commentary_agents         -> commentary_agents          (4 rows)
--   commentary_cache          -> commentary_cache           (11 rows)
--
-- research_agents is named so because public.agents is an unrelated existing
-- table (uuid ids). The active chat prompt template picks the chat LLM, so
-- its id and model must copy exactly; the parity gate checks it.
--
-- Mongo does not enforce "one active template", and creating or activating
-- a template is not atomic in the app today, so is_active is indexed but not
-- constrained here: a constraint could reject a write the app makes now.
--
-- Same rules as 20261102120000_research_corpus_tables.sql (id = Mongo _id
-- hex, extra, mongo_shape, mongo_hash; no defaults on mirrored fields;
-- service role only).

create table public.chat_prompt_templates (
  id text collate "C" primary key default public.gen_object_id(),
  name text,
  description text,
  instructions text,
  -- Absent on 3 of 13 rows; the reader then falls back to LLM_MODEL.
  model text,
  is_active boolean,
  created_by text,
  date_created timestamptz,
  date_updated timestamptz,
  -- [{question_id, actual_response, timestamp, source_id}], always replaced whole.
  test_results jsonb,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint chat_prompt_templates_id_hex check (id ~ '^[0-9a-f]{24}$')
);

create index chat_prompt_templates_active_idx
  on public.chat_prompt_templates (is_active) where is_active;

create table public.document_prompt_templates (
  id text collate "C" primary key default public.gen_object_id(),
  name text,
  description text,
  instructions text,
  model text,                         -- absent on 10 of 15 rows
  is_active boolean,
  created_by text,
  date_created timestamptz,
  date_updated timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint document_prompt_templates_id_hex check (id ~ '^[0-9a-f]{24}$')
);

create index document_prompt_templates_active_idx
  on public.document_prompt_templates (is_active) where is_active;

-- Empty in Mongo today; shape from qa_manager.create_question.
create table public.qa_questions (
  id text collate "C" primary key default public.gen_object_id(),
  question text,
  expected_answer text,
  category text,
  difficulty text,
  created_by text,
  date_created timestamptz,
  date_updated timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint qa_questions_id_hex check (id ~ '^[0-9a-f]{24}$')
);

create table public.research_agents (
  -- Keeps 697bec1ac376b7041fd474d3, the document-generation agent hardcoded
  -- in both repos.
  id text collate "C" primary key default public.gen_object_id(),
  user_id text collate "C",           -- 'system_admin' for the shared agents
  source_id text collate "C",         -- explicit null on 2 agents
  name text,
  instructions text,
  description text,
  date_created timestamptz,
  date_updated timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint research_agents_id_hex check (id ~ '^[0-9a-f]{24}$')
);

create index research_agents_user_created_idx
  on public.research_agents (user_id, date_created desc);
create index research_agents_source_created_idx
  on public.research_agents (source_id, date_created desc);

create table public.commentary_agents (
  id text collate "C" primary key default public.gen_object_id(),
  name text,
  description text,
  instructions text,
  source_id text collate "C",
  date_created timestamptz,
  date_updated timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint commentary_agents_id_hex check (id ~ '^[0-9a-f]{24}$')
);

create table public.commentary_cache (
  id text collate "C" primary key default public.gen_object_id(),
  document_id text collate "C",
  source_id text collate "C",
  agent_ids_hash text,                -- md5 of the sorted agent ids
  commentaries jsonb,
  date_created timestamptz,
  date_accessed timestamptz,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint commentary_cache_id_hex check (id ~ '^[0-9a-f]{24}$')
);

create index commentary_cache_lookup_idx
  on public.commentary_cache (document_id, source_id, agent_ids_hash);

comment on table public.chat_prompt_templates is
  'PIP-1503: mirror of Mongo prompt_templates. The active row''s model picks the chat LLM.';
comment on table public.document_prompt_templates is
  'PIP-1503: mirror of Mongo document_prompt_templates. Referenced by project_documents.template_id and tasks.document_prompt_template_id.';
comment on table public.qa_questions is
  'PIP-1503: mirror of Mongo qa_questions (agents admin QA set).';
comment on table public.research_agents is
  'PIP-1503: mirror of Mongo agents (research/source agents). Not public.agents.';
comment on table public.commentary_agents is
  'PIP-1503: mirror of Mongo commentary_agents.';
comment on table public.commentary_cache is
  'PIP-1503: mirror of Mongo commentary_cache.';

alter table public.chat_prompt_templates enable row level security;
alter table public.document_prompt_templates enable row level security;
alter table public.qa_questions enable row level security;
alter table public.research_agents enable row level security;
alter table public.commentary_agents enable row level security;
alter table public.commentary_cache enable row level security;
revoke all on table public.chat_prompt_templates from anon, authenticated;
revoke all on table public.document_prompt_templates from anon, authenticated;
revoke all on table public.qa_questions from anon, authenticated;
revoke all on table public.research_agents from anon, authenticated;
revoke all on table public.commentary_agents from anon, authenticated;
revoke all on table public.commentary_cache from anon, authenticated;
