-- PIP-885 / position corpus — registry of cited + legislative testimony articles
-- Thin metadata only (no article body). Bodies live in Mongo; searchable chunks in
-- Pinecone index mcpp-position (posart_* vectors).
--
-- CREATE-only. Does not alter position_documents / position_sections /
-- position_recommendations / bills.
-- Writes via service-role from Mackinac-Research-API
-- scripts/ingest_position_source_articles.py.

create table if not exists position_source_articles (
  article_id text primary key,
  mongo_id text,
  title text,
  article_type text,
  outlet text,
  source_url text,
  published_date date,
  cited_by_position_doc boolean not null default false,
  is_legislative_testimony boolean not null default false,
  stance_bearing boolean not null default false,
  chunk_count integer not null default 0,
  content_chars integer not null default 0,
  ingested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists position_source_articles_cited_idx
  on position_source_articles (cited_by_position_doc)
  where cited_by_position_doc = true;

create index if not exists position_source_articles_testimony_idx
  on position_source_articles (is_legislative_testimony)
  where is_legislative_testimony = true;

create index if not exists position_source_articles_outlet_idx
  on position_source_articles (outlet);

create index if not exists position_source_articles_stance_idx
  on position_source_articles (stance_bearing);

create trigger position_source_articles_set_updated_at
  before update on position_source_articles
  for each row execute function bill_tracker_set_updated_at();

alter table position_source_articles enable row level security;

create policy "position_source_articles is publicly readable"
  on position_source_articles for select using (true);
