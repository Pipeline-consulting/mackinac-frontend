-- Word search over House and Senate Fiscal Agency analysis text.
--
-- The GIN index is on this side table, not on fiscal_agency_analyses itself,
-- so it can be filled in batches by the Pinecone sync. Only extracted rows
-- with text are indexed. Service role only.

create table if not exists public.fiscal_agency_analysis_search (
  analysis_id uuid primary key references public.fiscal_agency_analyses (id) on delete cascade,
  session text not null,
  agency text not null,
  tsv tsvector not null,
  refreshed_at timestamptz not null default now()
);

create index if not exists fiscal_agency_analysis_search_tsv_idx
  on public.fiscal_agency_analysis_search using gin (tsv);
create index if not exists fiscal_agency_analysis_search_session_idx
  on public.fiscal_agency_analysis_search (session);

alter table public.fiscal_agency_analysis_search enable row level security;
revoke all on table public.fiscal_agency_analysis_search from anon, authenticated;

create or replace function public.refresh_fiscal_agency_analysis_search(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  written integer;
begin
  if p_ids is null then
    raise exception 'refresh_fiscal_agency_analysis_search needs p_ids';
  end if;

  delete from public.fiscal_agency_analysis_search
  where analysis_id = any (p_ids);

  insert into public.fiscal_agency_analysis_search (analysis_id, session, agency, tsv)
  select a.id, a.session, a.agency,
         to_tsvector(
           'english',
           left(concat_ws(' ', a.title, a.content), 900000)
         )
  from public.fiscal_agency_analyses a
  where a.id = any (p_ids)
    and a.status = 'extracted'
    and coalesce(a.content, '') <> '';
  get diagnostics written = row_count;
  return written;
end;
$$;

create or replace function public.search_fiscal_agency_analyses(
  q text,
  max_rows integer default 5
)
returns table (
  id uuid,
  title text,
  agency text,
  session text,
  file_url text,
  rank real,
  snippet text
)
language sql
stable
security definer
set search_path = public
as $$
  with query as (
    select websearch_to_tsquery('english', q) as tsq
  ),
  ranked as (
    select s.analysis_id, ts_rank(s.tsv, query.tsq) as rank
    from public.fiscal_agency_analysis_search s
    cross join query
    where s.tsv @@ query.tsq
    order by rank desc
    limit greatest(1, least(coalesce(max_rows, 5), 10))
  )
  select a.id,
         a.title,
         a.agency,
         a.session,
         a.file_url,
         r.rank,
         ts_headline(
           'english',
           left(concat_ws(' ', a.title, a.content), 60000),
           (select tsq from query),
           'MaxWords=45, MinWords=20, MaxFragments=2, StartSel=**, StopSel=**'
         )
  from ranked r
  join public.fiscal_agency_analyses a on a.id = r.analysis_id
  order by r.rank desc;
$$;

revoke all on function public.refresh_fiscal_agency_analysis_search(uuid[]) from public, anon, authenticated;
grant execute on function public.refresh_fiscal_agency_analysis_search(uuid[]) to service_role;
revoke all on function public.search_fiscal_agency_analyses(text, integer) from public, anon, authenticated;
grant execute on function public.search_fiscal_agency_analyses(text, integer) to service_role;
