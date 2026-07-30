-- PIP-851 — Mackinac position corpus (primers + recommendation docs)
-- Tables: position_documents, position_sections, position_recommendations
-- Apply on STAGING first, then promote to prod.
--
-- CREATE-only. Does not alter bills / bill_* / bill_michiganvotes.
-- Writes via service-role key from Mackinac-Research-API
-- scripts/ingest_pip851_position_docs.py (bypasses RLS).

-- ---------------------------------------------------------------------------
-- position_documents — one row per PDF / source document
-- ---------------------------------------------------------------------------
create table if not exists position_documents (
  id uuid primary key default gen_random_uuid(),
  doc_key text not null unique,
  title text not null,
  source_type text not null check (source_type in (
    'policy_primer', 'principles_paper', 'policy_recommendations'
  )),
  issue_area text,
  published_date date,
  source_url text,
  file_name text,
  stance_bearing boolean not null default true,
  outlet text not null default 'mackinac',
  chunk_mode text not null check (chunk_mode in (
    'primer_sections', 'numbered_principles', 'numbered_recommendations'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger position_documents_set_updated_at
  before update on position_documents
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- position_sections — primer / principles chunks
-- ---------------------------------------------------------------------------
create table if not exists position_sections (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references position_documents(id) on delete cascade,
  section_key text not null,
  section_title text not null,
  body_text text not null,
  sequence integer not null default 0,
  issue_area text,
  published_date date,
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, section_key, sequence)
);

create index if not exists position_sections_document_id_idx
  on position_sections (document_id);

create index if not exists position_sections_section_key_idx
  on position_sections (section_key);

create trigger position_sections_set_updated_at
  before update on position_sections
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- position_recommendations — numbered recs + cited ArticleID
-- ---------------------------------------------------------------------------
create table if not exists position_recommendations (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references position_documents(id) on delete cascade,
  recommendation_number integer not null,
  issue_area text,
  recommendation_text text not null,
  cited_article_id text,
  cited_article_url text,
  published_date date,
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, recommendation_number)
);

create index if not exists position_recommendations_document_id_idx
  on position_recommendations (document_id);

create index if not exists position_recommendations_cited_article_id_idx
  on position_recommendations (cited_article_id)
  where cited_article_id is not null;

create index if not exists position_recommendations_issue_area_idx
  on position_recommendations (issue_area);

create trigger position_recommendations_set_updated_at
  before update on position_recommendations
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS — public read; writes only via service role
-- ---------------------------------------------------------------------------
alter table position_documents enable row level security;
alter table position_sections enable row level security;
alter table position_recommendations enable row level security;

create policy "position_documents is publicly readable"
  on position_documents for select using (true);

create policy "position_sections is publicly readable"
  on position_sections for select using (true);

create policy "position_recommendations is publicly readable"
  on position_recommendations for select using (true);
