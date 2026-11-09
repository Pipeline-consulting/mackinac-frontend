-- MCL public act index moves from Mongo to Supabase (PIP-1503, stage A2).
--
-- Mirrors Mongo mcl_public_act_index (20,307 rows): one row per public act,
-- listing the MCL sections it touched. Built from the corpus by
-- scripts/build_mcl_act_index.py and read by chat act lookups.
-- Regenerable from research_documents, so the rebuild is the fallback.
--
-- Same rules as 20261108120000_research_corpus_tables.sql (extra,
-- mongo_shape, mongo_hash; no defaults on mirrored fields; service role only).

create table public.mcl_public_act_index (
  -- Mongo _id, "YEAR:NUMBER", e.g. '2023:200'.
  id text collate "C" primary key,
  act_year integer not null,
  act_number integer not null,
  act_key text,
  act_label text,
  action_counts jsonb,           -- {action: count}
  -- [{mongo_id, section_number, chapter, title, action, act_label,
  --   effect_type, effective_date}]. mongo_id stays valid: corpus ids are
  -- unchanged in research_documents.
  affected_sections jsonb,
  section_count integer,
  extra jsonb not null default '{}'::jsonb,
  mongo_shape jsonb not null default '{}'::jsonb,
  mongo_hash text,
  synced_at timestamptz not null default now(),
  constraint mcl_public_act_index_id_format check (id ~ '^[0-9]{4}:[0-9]+$'),
  -- Mirrors Mongo act_year_number_unique.
  constraint mcl_public_act_index_year_number_unique unique (act_year, act_number)
);

comment on table public.mcl_public_act_index is
  'PIP-1503: mirror of Mongo mcl_public_act_index -- MCL sections touched by each public act. Rebuildable from research_documents.';

alter table public.mcl_public_act_index enable row level security;
revoke all on table public.mcl_public_act_index from anon, authenticated;
