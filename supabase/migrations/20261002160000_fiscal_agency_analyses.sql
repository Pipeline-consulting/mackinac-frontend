-- HFA/SFA analyses for bills that became Public Acts (PIP-1275).
-- One row per legislature file URL. Bill and Public Act links are children
-- so a package PDF is stored once. Writes are service-role only.
-- Do not put companion bills here from PDF wording — only PAT-mapped bills
-- whose page actually linked the file.

create table if not exists public.fiscal_agency_analyses (
  id uuid primary key default gen_random_uuid(),

  file_url text not null,
  agency text not null check (agency in ('HFA', 'SFA')),
  session text not null,
  analysis_stage text not null default 'unspecified'
    check (analysis_stage in (
      'as introduced',
      'as reported',
      'as passed',
      'as enrolled',
      'as enacted',
      'unspecified'
    )),
  analysis_date date,
  title text,
  link_text text not null default '',
  file_ext text not null default 'pdf' check (file_ext in ('pdf', 'htm')),
  file_sha256 text,
  content text,
  content_hash text,
  extraction_method text,
  page_count integer,
  status text not null default 'extracted'
    check (status in ('extracted', 'held', 'error')),
  hold_reason text,
  scraped_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint fiscal_agency_analyses_file_url_unique unique (file_url)
);

comment on table public.fiscal_agency_analyses is
  'One House or Senate Fiscal Agency file. file_url is the legislature original; content is extracted text. No PDF bytes.';

create index if not exists faa_session_agency_idx
  on public.fiscal_agency_analyses (session, agency);
create index if not exists faa_status_idx
  on public.fiscal_agency_analyses (status);

create trigger fiscal_agency_analyses_set_updated_at
  before update on public.fiscal_agency_analyses
  for each row execute function bill_tracker_set_updated_at();

create table if not exists public.fiscal_agency_analysis_public_acts (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null
    references public.fiscal_agency_analyses(id) on delete cascade,
  pa_year integer not null,
  pa_number integer not null,
  subject text,
  effective_date date,
  effective_date_raw text,
  created_at timestamptz not null default now(),

  constraint faa_public_acts_unique unique (analysis_id, pa_year, pa_number)
);

comment on table public.fiscal_agency_analysis_public_acts is
  'Public Act rows from the PAT that map to this analysis file.';

create index if not exists faa_public_acts_lookup_idx
  on public.fiscal_agency_analysis_public_acts (pa_year, pa_number);

create table if not exists public.fiscal_agency_analysis_bills (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null
    references public.fiscal_agency_analyses(id) on delete cascade,
  legislative_cycle text not null,
  bill_type text not null check (bill_type in ('HB', 'SB')),
  bill_number text not null,
  source_id text,
  bill_page_url text,
  bill_id uuid references public.bills(id) on delete set null,
  created_at timestamptz not null default now(),

  constraint faa_bills_unique unique (
    analysis_id, legislative_cycle, bill_type, bill_number
  )
);

comment on table public.fiscal_agency_analysis_bills is
  'Enrolled bills whose legislature page linked this file. bill_id is filled when the Bill Tracker row exists.';

create index if not exists faa_bills_lookup_idx
  on public.fiscal_agency_analysis_bills (legislative_cycle, bill_type, bill_number);
create index if not exists faa_bills_bill_id_idx
  on public.fiscal_agency_analysis_bills (bill_id);

alter table public.fiscal_agency_analyses enable row level security;
alter table public.fiscal_agency_analysis_public_acts enable row level security;
alter table public.fiscal_agency_analysis_bills enable row level security;

create policy "fiscal analyses readable by bill tracker"
  on public.fiscal_agency_analyses for select
  to authenticated
  using (public.can_access_bill_tracker(auth.uid()));

create policy "fiscal analysis acts readable by bill tracker"
  on public.fiscal_agency_analysis_public_acts for select
  to authenticated
  using (public.can_access_bill_tracker(auth.uid()));

create policy "fiscal analysis bills readable by bill tracker"
  on public.fiscal_agency_analysis_bills for select
  to authenticated
  using (public.can_access_bill_tracker(auth.uid()));
