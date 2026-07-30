-- PIP-852 / BT-28 — MichiganVotes topic prefix → Mackinac issue area map
-- Tables: mackinac_issue_areas, mv_topic_issue_area_map
-- Apply on STAGING first, then promote to prod.
--
-- Leaf Category.Name values inherit via split_part(topic, ':', 1).
-- Canonical targets = Policy Recommendations 2026 eight areas (not website nine).
-- Writes via service-role key from Mackinac-Research-API
-- scripts/seed_mv_topic_issue_area_map.py (bypasses RLS).

-- ---------------------------------------------------------------------------
-- mackinac_issue_areas — Policy 2026 canonical set
-- ---------------------------------------------------------------------------
create table if not exists mackinac_issue_areas (
  slug text primary key,
  label text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into mackinac_issue_areas (slug, label, sort_order) values
  ('fiscal', 'Fiscal', 1),
  ('education', 'Education', 2),
  ('energy_environment', 'Energy & Environment', 3),
  ('regulation', 'Regulation', 4),
  ('elections', 'Elections', 5),
  ('transparency', 'Transparency', 6),
  ('criminal_justice', 'Criminal Justice', 7),
  ('labor', 'Labor', 8)
on conflict (slug) do update
  set label = excluded.label,
      sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- mv_topic_issue_area_map — one row per top-level MV topic prefix
-- ---------------------------------------------------------------------------
create table if not exists mv_topic_issue_area_map (
  topic_prefix text primary key,
  is_unmapped boolean not null default false,
  -- Labels matching mackinac_issue_areas.label (0..N). Empty when is_unmapped.
  issue_areas text[] not null default '{}',
  -- Optional fractional weights keyed by issue area label, e.g. {"Fiscal": 0.6, "Regulation": 0.4}
  weights jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mv_topic_map_areas_consistent check (
    (is_unmapped = true and cardinality(issue_areas) = 0)
    or (is_unmapped = false and cardinality(issue_areas) >= 1)
  )
);

create index if not exists mv_topic_map_unmapped_idx
  on mv_topic_issue_area_map (is_unmapped)
  where is_unmapped = true;

create index if not exists mv_topic_map_issue_areas_gin
  on mv_topic_issue_area_map using gin (issue_areas);

create trigger mv_topic_issue_area_map_set_updated_at
  before update on mv_topic_issue_area_map
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS — public read; writes only via service role
-- ---------------------------------------------------------------------------
alter table mackinac_issue_areas enable row level security;
alter table mv_topic_issue_area_map enable row level security;

create policy "mackinac_issue_areas is publicly readable"
  on mackinac_issue_areas for select using (true);

create policy "mv_topic_issue_area_map is publicly readable"
  on mv_topic_issue_area_map for select using (true);
