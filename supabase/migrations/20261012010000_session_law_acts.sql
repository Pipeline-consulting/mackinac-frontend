-- Historical Michigan session laws, split per Public Act (PIP-859).
-- One row per act as enacted (1963-1983 HathiTrust volumes to start; the
-- 1987-1994 enrolled-bill backfill lands in the same table later).
-- Supabase is the ONLY text store, like bills (PIP-1280): embeddings live in
-- the main Pinecone index under their own namespace, no Mongo copy.
-- Writes are service-role only (loader script + sync job).

create table if not exists public.session_law_acts (
  id uuid primary key default gen_random_uuid(),

  act_year integer not null,
  act_number integer not null,
  -- 'extra' is a year with a single, unnumbered extra session.
  session_type text not null default 'regular'
    check (session_type in ('regular', 'extra', 'first_extra', 'second_extra')),
  act_title text not null default '',
  full_text text not null,
  -- Approval date as printed in the volume ("February 6, 1978"); kept raw
  -- because OCR makes strict date parsing unreliable.
  approved_date text,
  volume_file text not null default '',
  page_start integer,
  page_end integer,
  mcl_sections_cited jsonb not null default '[]'::jsonb,
  -- True for the 11 acts whose source scan is missing printed pages.
  partial boolean not null default false,
  partial_reason text not null default '',
  content_hash text,
  source text not null default 'hathitrust_volume',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint session_law_acts_natural_key unique (act_year, act_number, session_type)
);

comment on table public.session_law_acts is
  'Historical Michigan session laws as enacted (PIP-859). Not current law: acts may since be amended or repealed. full_text is OCR from HathiTrust volumes.';

create index if not exists session_law_acts_year_idx
  on public.session_law_acts (act_year);

create trigger session_law_acts_set_updated_at
  before update on public.session_law_acts
  for each row execute function bill_tracker_set_updated_at();

alter table public.session_law_acts enable row level security;

-- Public historical laws: any signed-in user may read. Writes stay with the
-- service role (no insert/update/delete policies).
create policy "session law acts readable by authenticated"
  on public.session_law_acts for select
  to authenticated
  using (true);
