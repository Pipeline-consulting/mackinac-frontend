-- Leaf-level MichiganVotes category → website topic map.
--
-- Companion to mv_prefix_website_topic_map (PIP-908), at finer granularity.
-- The prefix map keys on the text before ':' and stores the set-union of every
-- topic of every leaf beneath it — so the `Health` prefix carries 11 topics
-- including Abortion, and every `Health: *` bill inherits all of them.
--
-- That is fine for display and scoring, and fatal for a hard exclusion gate:
-- gating on prefix-resolved topics excludes ~30% of the 2025-2026 cycle (995
-- bills, 845 of which also carry a core topic) instead of ~5% (164). This table
-- exists so the gate can run on precise per-leaf topics instead.
--
-- Seeded by Mackinac-Research-API scripts/seed_mv_category_website_topic_map.py
-- (service-role key, bypasses RLS) from the official org.Topic_Category join,
-- plus four supplemental rules that reach topics the official join never
-- assigns. Reproducible artifact:
--   Wiki/bill-tracker/relevance/review/mv_official_category_topics_visible.csv
--
-- Apply on STAGING first, then promote to prod.

create table if not exists mv_category_website_topic_map (
  category_name  text primary key,
  is_unmapped    boolean not null default false,
  -- Labels matching michiganvotes_website_topics.label (0..N). Empty when is_unmapped.
  website_topics text[] not null default '{}',
  -- 'official'     — from org.Topic_Category ⋈ gov.Category
  -- 'supplemental' — hand rule; see SUPPLEMENTAL_LEAF_RULES in official_topic_map.py
  source         text not null default 'official',
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint mv_category_website_topic_map_consistent check (
    (is_unmapped = true and cardinality(website_topics) = 0)
    or (is_unmapped = false and cardinality(website_topics) >= 1)
  ),
  constraint mv_category_website_topic_map_source check (
    source in ('official', 'supplemental')
  )
);

comment on table mv_category_website_topic_map is
  'PIP-978 leaf category → website topics. The ONLY valid input to the relevance exclusion gate; the prefix map is too broad to gate on.';

create index if not exists mv_category_website_topic_map_topics_gin
  on mv_category_website_topic_map using gin (website_topics);

create index if not exists mv_category_website_topic_map_source_idx
  on mv_category_website_topic_map (source)
  where source = 'supplemental';

create trigger mv_category_website_topic_map_set_updated_at
  before update on mv_category_website_topic_map
  for each row execute function bill_tracker_set_updated_at();

-- RLS — public read; writes only via service role (matches PIP-908 tables).
alter table mv_category_website_topic_map enable row level security;

create policy "mv_category_website_topic_map is publicly readable"
  on mv_category_website_topic_map for select using (true);
