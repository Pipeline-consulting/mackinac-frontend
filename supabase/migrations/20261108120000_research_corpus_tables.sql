-- Research corpus moves from Mongo to Supabase (PIP-1503, stage A2).
--
-- Mirrors three Mongo collections:
--   sources                -> research_sources
--   mackinac_research_docs -> research_documents (+ research_document_summaries)
--
-- Data first, app last: these tables are filled and kept in sync by
-- scripts/migrate_mongo_to_supabase.py and scripts/sync_mongo_to_supabase.py
-- while the app keeps reading and writing Mongo. Nothing in the app reads
-- these tables until stage D flips a per-domain env flag. Creating them
-- changes no existing table and no app behaviour.
--
-- Rules shared by every PIP-1503 table:
--   * id is the Mongo _id hex, unchanged. Pinecone vector ids, /regulation/:id
--     links, highlights.document_id, project_linked_documents.doc_id and the
--     ids hardcoded in both repos all keep resolving. New rows get
--     gen_object_id(), which keeps ObjectId's time-ordered prefix, so
--     "order by id" still means insertion order (the Library pages by _id).
--   * Fields that are filtered, sorted, searched or large get a typed column.
--     Every other Mongo field goes to extra jsonb under its own key, so a new
--     field in a scraper never needs a migration. Values JSON cannot hold
--     (dates, ObjectIds, NaN) are stored there as MongoDB Extended JSON
--     ({"$date": ...}, {"$oid": ...}, {"$numberDouble": "NaN"}).
--   * mongo_shape records what a typed column cannot: keys that were an
--     explicit null (vs. absent), NaN values, timestamps that were ISO strings
--     (the original string is kept), the html_content layout, and values with
--     NUL characters (Postgres text cannot store U+0000). With it the mapper
--     rebuilds the exact Mongo document, which the parity gate checks.
--   * mongo_hash is the sha256 of the canonical Mongo document; the sync
--     re-writes a row only when it changes. synced_at is bookkeeping.
--   * No updated_at trigger and no defaults on mirrored fields: the copy
--     carries Mongo's own values, and a trigger would overwrite them on sync.
--   * Only unique keys the app already relies on become unique here: Mongo's
--     real unique indexes, plus keys the writers declare and the data already
--     meets (0 duplicates on 2026-11-02). Anything else could reject a write
--     the app makes today. Text columns that mirror a Mongo sort use COLLATE "C" (binary
--     order, as Mongo compares strings).
--   * Backend-owned, service role only: RLS on with no policies, and anon /
--     authenticated revoked. The SPA reaches this data only through the API.
--
-- Full-text search over research_documents is added by the next migration
-- (research_corpus_search), which must be applied before the first copy.

-- New ids for rows created in Postgres: 8 hex chars of epoch seconds then 16
-- random hex chars -- the same 24-hex shape and time ordering as an ObjectId.
create function public.gen_object_id()
returns text
language sql
volatile
set search_path = ''
as $$
  select lpad(to_hex(floor(extract(epoch from clock_timestamp()))::bigint), 8, '0')
         || substr(md5(gen_random_uuid()::text), 1, 16);
$$;

comment on function public.gen_object_id() is
  'PIP-1503: 24-hex id with an ObjectId-style timestamp prefix, for rows created in Postgres in tables migrated from Mongo.';

revoke all on function public.gen_object_id() from public, anon, authenticated;
grant execute on function public.gen_object_id() to service_role;

-- ---------------------------------------------------------------------------
-- research_sources <- Mongo sources (7 rows). Named research_sources because
-- public.sources is an unrelated existing table.
-- ---------------------------------------------------------------------------
create table public.research_sources (
  id text collate "C" primary key default public.gen_object_id(),
  name text,
  url text,
  description text,
  -- Kept verbatim. Still names the legacy per-source collections
  -- (mcl_sections, admin_codes, mcpp-pubs); informational after the switch,
  -- when every source resolves to research_documents.
  collection_name text,
  -- Read by get_pinecone_index_for_source; keyword search finds its source by
  -- matching this against the running Pinecone index.
  pinecone_index text,
  -- Atlas Search index name. Obsolete after the switch; kept so the
  -- "search configured?" check behaves the same.
  search_index text,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint research_sources_id_hex check (id ~ '^[0-9a-f]{24}$')
);

comment on table public.research_sources is
  'PIP-1503: mirror of Mongo sources. id = Mongo _id hex (hardcoded ids such as 68c1939a77ac17aa078792a3 keep working).';

create index research_sources_name_idx on public.research_sources (name);

-- ---------------------------------------------------------------------------
-- research_documents <- Mongo mackinac_research_docs (93,335 docs on
-- 2026-11-02, six sources). One wide table, as in Mongo: per-source columns
-- are simply null for other sources.
--
-- Not copied in this phase: the 3,234 inactive / stale-marked article copies
-- (source Articles and (is_active = false or stale_marked_for_removal =
-- true)). Tracked in .plans/followups-after-mongo-migration.md; they must be
-- settled before Mongo is paused.
-- ---------------------------------------------------------------------------
create table public.research_documents (
  id text collate "C" primary key default public.gen_object_id(),
  source text collate "C" not null,
  source_id text collate "C" not null references public.research_sources (id),
  -- Set only on AG ('ag_opinion', 'ag_historical_report') and fiscal
  -- ('fiscal_agency_analysis') documents.
  document_type text,
  -- 31 article titles are NaN floats in Mongo: stored null + mongo_shape.nan.
  title text collate "C",
  content text,
  -- MCL and Constitution: top-level text_content.
  -- Admin Code: html_content.text_content (mongo_shape.html = 'object').
  text_content text,
  -- MCL: html_content string (mongo_shape.html = 'string').
  -- Admin Code: html_content.html_content (mongo_shape.html = 'object').
  -- Articles: htmlcontent (mongo_shape.html = 'htmlcontent').
  html_content text,
  is_active boolean,
  content_hash text,
  source_url text,
  -- BSON dates on MCL / Admin Code; ISO strings on AG / fiscal (original
  -- string kept in mongo_shape.ts_strings). Articles and Constitution have none.
  created_at timestamptz,
  updated_at timestamptz,

  -- Michigan Compiled Laws
  section_number text collate "C",
  chapter text collate "C",
  act_info jsonb,                -- {act_document, act_type, act_description, act_url}
  division_info jsonb,           -- {division_document, division_description, division_url}
  table_row jsonb,               -- {document, type, description}
  history jsonb,                 -- [{action, act_year, act_number, act_label, effect_type, effective_date, ...}]
  act_document text collate "C" generated always as (act_info ->> 'act_document') stored,
  act_description text collate "C" generated always as (act_info ->> 'act_description') stored,
  table_row_document text collate "C" generated always as (table_row ->> 'document') stored,

  -- Michigan Administrative Code
  department text collate "C",
  bureau text collate "C",
  rule_start text collate "C",   -- Mongo "start", e.g. 'R 325.10101'
  rule_end text collate "C",     -- Mongo "end"
  -- Leading rule-part number of rule_start ('R 325.10101' -> '325'). Replaces
  -- the case-insensitive ^\s*R\s*<n>\. regex in _lookup_mac_rule; the range
  -- check stays in Python.
  rule_prefix text collate "C" generated always as
    (substring(rule_start from '^\s*[Rr]\s*([0-9]+)\.')) stored,

  -- Mackinac Website Publications/Articles
  article_id text collate "C",   -- Mongo "ArticleID" (always a string)
  article_type text,
  published_date text collate "C", -- 'YYYY-MM-DD' string, compared as text like Mongo
  outlet text,
  is_position_source boolean,
  stale_marked_for_removal boolean,

  -- Michigan Attorney General Opinions
  opinion_number integer,        -- null on 6,529 historical records
  opinion_suffix text collate "C",
  opinion_label text,
  is_historical boolean,
  record_key text,
  year integer,

  -- AG and fiscal analyses
  cited_mcl_sections text[],

  -- Michigan House and Senate Fiscal Agency Analyses
  agency text,
  pa_keys text[],
  file_url text,
  bills jsonb,                   -- [{cycle, type, number, source_id}]
  -- public.fiscal_agency_analyses.id. Deliberately no foreign key, so a
  -- delete there never cascades here; the parity check verifies it.
  supabase_id uuid,

  -- Michigan Constitution Archive
  article_number text collate "C",

  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint research_documents_id_hex check (id ~ '^[0-9a-f]{24}$')
);

comment on table public.research_documents is
  'PIP-1503: mirror of Mongo mackinac_research_docs (MCL, Admin Code, Articles, AG opinions, fiscal analyses, Constitution). id = Mongo _id hex = Pinecone vector id base.';
comment on column public.research_documents.extra is
  'Every Mongo field without its own column, under its original key. Non-JSON values as MongoDB Extended JSON.';
comment on column public.research_documents.mongo_shape is
  'Rebuild hints for the exact Mongo document: html layout, explicit-null keys, NaN keys, original ISO timestamp strings, NUL-bearing values.';

-- Paging by source in _id order (Library list, sync).
create index research_documents_source_id_idx on public.research_documents (source, id);
create index research_documents_source_ref_idx on public.research_documents (source_id, id);
-- Mirrors Mongo ArticleID_1_source_1_autocreated. Not unique: 2,360 ArticleIDs
-- have an active and a stale copy in Mongo.
create index research_documents_article_idx on public.research_documents (article_id, source);
-- Mirrors Mongo section_number_1_source_1_table_row.document_1_autocreated.
-- Not unique: two MCL sections are stored twice in Mongo today.
create index research_documents_section_idx
  on public.research_documents (section_number, source, table_row_document);
-- MCL chapter browse and the ^<chapter>\. section prefix match (C collation
-- lets LIKE '<chapter>.%' use this btree).
create index research_documents_chapter_idx on public.research_documents (source_id, chapter);
create index research_documents_act_document_idx on public.research_documents (source, act_document);
-- Admin Code browse and rule lookup.
create index research_documents_mac_dept_idx on public.research_documents (source_id, department, bureau);
create index research_documents_rule_prefix_idx on public.research_documents (source, rule_prefix);
-- Article date-window queries (published_date >= floor).
create index research_documents_published_idx on public.research_documents (source, published_date desc);
-- Mirrors Mongo ag_opinions_by_number. Not unique: historical opinions reuse
-- numbers and 6,529 have none.
create index research_documents_ag_number_idx
  on public.research_documents (source, opinion_number, opinion_suffix);
create index research_documents_record_key_idx
  on public.research_documents (record_key) where record_key is not null;
-- Mirrors Mongo ag_opinions_by_cited_mcl and fiscal_analyses_pa_keys.
create index research_documents_cited_mcl_idx
  on public.research_documents using gin (cited_mcl_sections);
create index research_documents_pa_keys_idx
  on public.research_documents using gin (pa_keys);
-- Mirrors fiscal_analyses_file_url_unique, which
-- scripts/sync_fiscal_analyses_to_pinecone.py (ensure_file_url_index) declares
-- so two runs cannot insert the same PDF. Production Mongo never got the
-- index, but no fiscal file_url repeats (2026-11-02). Same partial filter:
-- fiscal rows with a non-empty url.
create unique index research_documents_fiscal_file_url_unique
  on public.research_documents (source, file_url)
  where source = 'Michigan House and Senate Fiscal Agency Analyses'
    and file_url > '';
-- history @> '[{"act_year": Y, "act_number": N}]' and bills @> '[{"type": T, "number": N}]'
-- replace Mongo $elemMatch.
create index research_documents_history_idx
  on public.research_documents using gin (history jsonb_path_ops);
create index research_documents_bills_idx
  on public.research_documents using gin (bills jsonb_path_ops);

alter table public.research_sources enable row level security;
alter table public.research_documents enable row level security;
revoke all on table public.research_sources from anon, authenticated;
revoke all on table public.research_documents from anon, authenticated;

-- ---------------------------------------------------------------------------
-- research_document_summaries <- the dynamic summary keys on corpus docs:
--   ai_summary / summary_timestamp                         -> agent_key ''
--   ai_summary_agent_<oid> / summary_timestamp_agent_<oid> -> agent_key '<oid>'
-- The mapper puts these keys back on the document, so /summary/{doc_id}
-- keeps its logic.
-- ---------------------------------------------------------------------------
create table public.research_document_summaries (
  document_id text collate "C" not null
    references public.research_documents (id) on delete cascade,
  agent_key text collate "C" not null default '',
  summary text not null,
  generated_at timestamptz,
  mongo_shape jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  primary key (document_id, agent_key),
  constraint research_document_summaries_agent_key_check
    check (agent_key = '' or agent_key ~ '^[0-9a-f]{24}$')
);

comment on table public.research_document_summaries is
  'PIP-1503: AI summaries that Mongo stores as ai_summary[_agent_<oid>] keys on the corpus document. agent_key '''' = the plain ai_summary.';

alter table public.research_document_summaries enable row level security;
revoke all on table public.research_document_summaries from anon, authenticated;
