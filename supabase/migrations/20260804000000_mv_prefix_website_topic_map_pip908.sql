-- PIP-908 — Legislature/MV category prefix → MichiganVotes website topic map
-- Tables: michiganvotes_website_topics, mv_prefix_website_topic_map
-- Apply on STAGING first, then promote to prod.
--
-- Leaf Category.Name values inherit via split_part(topic, ':', 1).
-- Canonical targets = michiganvotes.org/topics (~41 website topics).
-- Writes via service-role key from Mackinac-Research-API
-- scripts/seed_mv_prefix_website_topic_map.py (bypasses RLS).
--
-- Do NOT wire the superseded PIP-852 mv_topic_issue_area_map into scoring.

-- ---------------------------------------------------------------------------
-- michiganvotes_website_topics — canonical website topic list
-- ---------------------------------------------------------------------------
create table if not exists michiganvotes_website_topics (
  slug text primary key,
  label text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into michiganvotes_website_topics (slug, label, sort_order) values
  ('abortion', 'Abortion', 1),
  ('agriculture', 'Agriculture', 2),
  ('animals', 'Animals', 3),
  ('budget', 'Budget', 4),
  ('business', 'Business', 5),
  ('children', 'Children', 6),
  ('civil_law', 'Civil Law', 7),
  ('civil_rights', 'Civil Rights', 8),
  ('commerce', 'Commerce', 9),
  ('construction', 'Construction', 10),
  ('consumer_protection', 'Consumer Protection', 11),
  ('criminal_law', 'Criminal Law', 12),
  ('economic_development', 'Economic Development', 13),
  ('education', 'Education', 14),
  ('elections', 'Elections', 15),
  ('energy', 'Energy', 16),
  ('environment', 'Environment', 17),
  ('financial_institutions', 'Financial Institutions', 18),
  ('firearms', 'Firearms', 19),
  ('food', 'Food', 20),
  ('gambling', 'Gambling', 21),
  ('health', 'Health', 22),
  ('housing', 'Housing', 23),
  ('human_services', 'Human Services', 24),
  ('labor', 'Labor', 25),
  ('land_use', 'Land Use', 26),
  ('licensing', 'Licensing', 27),
  ('liquor', 'Liquor', 28),
  ('local_government', 'Local Government', 29),
  ('military', 'Military', 30),
  ('natural_resources', 'Natural Resources', 31),
  ('public_safety', 'Public Safety', 32),
  ('public_utilities', 'Public Utilities', 33),
  ('regulations', 'Regulations', 34),
  ('religion_church', 'Religion/Church', 35),
  ('senior_citizens', 'Senior Citizens', 36),
  ('state_government', 'State Government', 37),
  ('taxes', 'Taxes', 38),
  ('technology', 'Technology', 39),
  ('transportation', 'Transportation', 40),
  ('water', 'Water', 41)
on conflict (slug) do update
  set label = excluded.label,
      sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- mv_prefix_website_topic_map — one row per top-level MV/legislature prefix
-- ---------------------------------------------------------------------------
create table if not exists mv_prefix_website_topic_map (
  topic_prefix text primary key,
  is_unmapped boolean not null default false,
  -- Labels matching michiganvotes_website_topics.label (0..N). Empty when is_unmapped.
  website_topics text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mv_prefix_website_topic_map_consistent check (
    (is_unmapped = true and cardinality(website_topics) = 0)
    or (is_unmapped = false and cardinality(website_topics) >= 1)
  )
);

create index if not exists mv_prefix_website_topic_map_unmapped_idx
  on mv_prefix_website_topic_map (is_unmapped)
  where is_unmapped = true;

create index if not exists mv_prefix_website_topic_map_topics_gin
  on mv_prefix_website_topic_map using gin (website_topics);

create trigger mv_prefix_website_topic_map_set_updated_at
  before update on mv_prefix_website_topic_map
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS — public read; writes only via service role
-- ---------------------------------------------------------------------------
alter table michiganvotes_website_topics enable row level security;
alter table mv_prefix_website_topic_map enable row level security;

create policy "michiganvotes_website_topics is publicly readable"
  on michiganvotes_website_topics for select using (true);

create policy "mv_prefix_website_topic_map is publicly readable"
  on mv_prefix_website_topic_map for select using (true);
