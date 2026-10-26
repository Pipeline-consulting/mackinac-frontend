-- Published Michigan Supreme Court and Court of Appeals opinions (PIP-912).
-- One row per CourtListener cluster. Supabase is the only text store, like
-- session laws: embeddings will live in the main Pinecone index under their
-- own namespace, no Mongo copy.
-- These are judicial opinions, not Attorney General opinions. Orders and
-- unpublished opinions are not loaded here.
-- Writes are service-role only (loader script). A signed-in user may read.

create table if not exists public.court_opinions (
  id uuid primary key default gen_random_uuid(),

  cluster_id bigint not null,
  court_id text not null check (court_id in ('mich', 'michctapp')),
  court_name text not null,
  case_name text not null,
  case_name_short text,
  case_name_full text,
  docket_number text,
  date_filed date not null,
  judges text,
  precedential_status text not null check (precedential_status = 'Published'),
  official_citation text,
  regional_citation text,
  citations jsonb not null default '[]'::jsonb,
  citation_count integer not null default 0,
  disposition text,
  syllabus text,
  summary text,
  -- One entry per saved opinion part: type, author, char_count, extraction_method.
  opinions jsonb not null default '[]'::jsonb,
  full_text text not null,
  char_count integer not null,
  extraction_method text not null,
  content_hash text not null,
  -- CourtListener's own source letters, not the chat display name.
  cl_source text not null,
  keep_reason text not null check (keep_reason in (
    'msc-page-under-800',
    'msc-2022-2026',
    'coa-published'
  )),
  filepath_pdf_harvard text,
  courtlistener_url text not null,
  snapshot_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint court_opinions_cluster_id_unique unique (cluster_id)
);

comment on table public.court_opinions is
  'Published Michigan Supreme Court and Court of Appeals opinions (PIP-912). Not Attorney General opinions, not orders, and not unpublished opinions. full_text is the slip opinion. Not a Mackinac Center position.';

create index if not exists court_opinions_court_date_idx
  on public.court_opinions (court_id, date_filed);
create index if not exists court_opinions_official_citation_idx
  on public.court_opinions (official_citation);
create index if not exists court_opinions_regional_citation_idx
  on public.court_opinions (regional_citation);
create index if not exists court_opinions_docket_number_idx
  on public.court_opinions (docket_number);

create trigger court_opinions_set_updated_at
  before update on public.court_opinions
  for each row execute function bill_tracker_set_updated_at();

alter table public.court_opinions enable row level security;

-- Any signed-in user may read. Writes stay with the service role
-- (no insert/update/delete policies).
create policy "court opinions readable by authenticated"
  on public.court_opinions for select
  to authenticated
  using (true);
