-- PIP-678 / BT-04 — MichiganVotes enrichment slice for relevance scoring
-- Table: bill_michiganvotes
-- Apply on STAGING first, then promote to prod.
--
-- One row per dump gov.Resolution. Links to bills when
-- (legislative_cycle, bill_type, bill_number) matches a scraper row.
-- Unmatched historical rows keep bill_id NULL so topic analysis_rate
-- can still use the full dump.
--
-- Writes via service-role key from Mackinac-Research-API
-- scripts/etl_michiganvotes_to_supabase.py (bypasses RLS).

-- ---------------------------------------------------------------------------
-- bill_michiganvotes
-- ---------------------------------------------------------------------------
create table if not exists bill_michiganvotes (
  id uuid primary key default gen_random_uuid(),

  -- Nullable: dump covers cycles/bills we have not scraped yet (e.g. 2023-2024).
  bill_id uuid unique references bills(id) on delete set null,

  mv_resolution_id integer not null unique,

  legislative_cycle text not null,           -- e.g. "2025-2026"
  bill_type text not null,                   -- HB / SB / HR / …
  bill_number text not null,                 -- digits only, leading zeros stripped

  topics text[] not null default '{}',       -- Category.Name values
  topic_ids integer[] not null default '{}', -- Category.ID values (stable for PIP-852)

  has_mackinac_analysis boolean not null default false,
  mackinac_analysis text,                    -- latest LabelID=1 Analysis text
  -- Null out migration artifact dates (2023-01-01) in the ETL, not here.
  analysis_saved_on timestamptz,

  -- [{mv_resolution_id, bill_type, bill_number, legislative_cycle}]
  tie_bars jsonb not null default '[]'::jsonb,

  mcl_refs text[] not null default '{}',     -- parsed "MCL x.y" tokens

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bmv_bill_id_idx
  on bill_michiganvotes (bill_id)
  where bill_id is not null;

create index if not exists bmv_cycle_type_num_idx
  on bill_michiganvotes (legislative_cycle, bill_type, bill_number);

create index if not exists bmv_topics_gin
  on bill_michiganvotes using gin (topics);

create index if not exists bmv_mcl_gin
  on bill_michiganvotes using gin (mcl_refs);

create index if not exists bmv_has_analysis_idx
  on bill_michiganvotes (has_mackinac_analysis)
  where has_mackinac_analysis = true;

create trigger bill_michiganvotes_set_updated_at
  before update on bill_michiganvotes
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS — public read; writes only via service role
-- ---------------------------------------------------------------------------
alter table bill_michiganvotes enable row level security;

create policy "bill_michiganvotes is publicly readable"
  on bill_michiganvotes for select using (true);
