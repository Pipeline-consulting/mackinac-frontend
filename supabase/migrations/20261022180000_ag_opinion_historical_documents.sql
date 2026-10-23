-- Pre-1963 Attorney General letters and bound reports.
--
-- ag_opinion_scrape_rows identifies a row by (run_id, opinion_number), and
-- opinion_number is required. These books often print no number, and the
-- same number can appear twice in one book. They cannot be stored there
-- without colliding with a live scrape row or with each other.
--
-- Identity is record_key: the collection, the book file, the PDF page, and
-- the letter's place on that page. opinion_number is saved only when the
-- book printed one. The live scraper tables are not changed.
--
-- RLS is on with no user policies. The SPA does not read this table.

create table if not exists ag_opinion_historical_documents (
  id uuid primary key default gen_random_uuid(),
  record_key text not null,
  load_id text not null,
  record_type text not null,
  is_historical boolean not null default true,
  source_collection text not null,
  volume_file text not null,
  report_year_first integer not null,
  report_year_last integer not null,
  opinion_number integer,
  opinion_number_raw text,
  date text,
  date_raw text,
  date_precision text not null,
  topic text,
  addressee text,
  attorney_general text,
  ag_signature_ocr text,
  pdf_page_start integer not null,
  pdf_page_end integer not null,
  printed_page_start integer,
  printed_page_end integer,
  sequence_on_page integer not null,
  raw_text text,
  text_from text,
  content_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ag_opinion_historical_documents_record_key_unique unique (record_key),
  constraint ag_opinion_historical_documents_record_type_check check (
    record_type in ('opinion', 'report', 'appendix')
  ),
  constraint ag_opinion_historical_documents_is_historical_check check (
    is_historical
  ),
  constraint ag_opinion_historical_documents_date_precision_check check (
    date_precision in ('exact', 'volume_year', 'unknown')
  )
);

comment on table ag_opinion_historical_documents is
  'Pre-1963 AG letters and bound reports. Identified by record_key, not by opinion number. Refined docs still go to Mongo mackinac_research_docs.';

comment on column ag_opinion_historical_documents.record_key is
  'Collection, book file, PDF page, and sequence on that page.';

comment on column ag_opinion_historical_documents.opinion_number is
  'Printed opinion number, when the book has one. Null when it does not.';

comment on column ag_opinion_historical_documents.date_precision is
  'exact when a day was read, volume_year when only the book year is known, unknown when even that is missing.';

create index if not exists ag_opinion_historical_documents_volume_idx
  on ag_opinion_historical_documents (volume_file, pdf_page_start);

create trigger ag_opinion_historical_documents_set_updated_at
  before update on ag_opinion_historical_documents
  for each row execute function handle_updated_at();

alter table ag_opinion_historical_documents enable row level security;
