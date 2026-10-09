-- PIP-1280 follow-up: rank bill keyword-search candidates before the 300-row
-- cap, and skip empty/whitespace HTML when refreshing the search table.
-- The original functions live in 20261009100000_bill_documents_full_text_search.sql.

create or replace function public.refresh_bill_document_search(
  p_bill_ids uuid[] default null,
  p_cycle text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  written integer;
begin
  if p_bill_ids is null and p_cycle is null then
    raise exception 'refresh_bill_document_search needs p_bill_ids or p_cycle';
  end if;

  delete from public.bill_document_search s
  using public.bills b
  where b.id = s.bill_id
    and (p_bill_ids is null or s.bill_id = any (p_bill_ids))
    and (p_cycle is null or b.legislative_cycle = p_cycle);

  insert into public.bill_document_search (bill_document_id, bill_id, legislative_cycle, bill_type, tsv)
  select d.id, b.id, b.legislative_cycle, b.bill_type,
         to_tsvector('english', left(d.html_content, 900000))
  from public.bill_documents d
  join public.bills b on b.id = d.bill_id
  where (p_bill_ids is null or b.id = any (p_bill_ids))
    and (p_cycle is null or b.legislative_cycle = p_cycle)
    and d.html_content is not null
    and length(btrim(d.html_content)) > 0
    and coalesce(d.file_url, '') not like '%/billanalysis/%'
    and not exists (
      select 1
      from public.bill_documents w
      where w.bill_id = b.id
        and w.html_content like '%Attack blocked by web application protection%'
    );
  get diagnostics written = row_count;
  return written;
end;
$$;

-- Candidates are ranked first; the 300-row cap keeps the top matches by rank.
create or replace function public.search_bill_documents(
  q text,
  cycle text default null,
  bill_types text[] default null,
  max_rows integer default 10
)
returns table (
  bill_document_id uuid,
  bill_id uuid,
  bill_type text,
  bill_number text,
  legislative_cycle text,
  title text,
  status text,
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
  candidates as (
    select s.bill_document_id, s.bill_id, ts_rank(s.tsv, query.tsq) as rank
    from public.bill_document_search s
    cross join query
    where s.tsv @@ query.tsq
      and (cycle is null or s.legislative_cycle = cycle)
      and (bill_types is null or s.bill_type = any (bill_types))
    order by rank desc
    limit 300
  ),
  best_per_bill as (
    select distinct on (bill_id) *
    from candidates
    order by bill_id, rank desc
  ),
  ranked as (
    select * from best_per_bill
    order by rank desc
    limit greatest(1, least(coalesce(max_rows, 10), 25))
  )
  select r.bill_document_id,
         b.id,
         b.bill_type,
         b.bill_number,
         b.legislative_cycle,
         b.title,
         b.status,
         d.file_url,
         r.rank,
         ts_headline(
           'english',
           left(regexp_replace(d.html_content, '<[^>]+>|&nbsp;', ' ', 'g'), 60000),
           (select tsq from query),
           'MaxWords=45, MinWords=20, MaxFragments=2, StartSel=**, StopSel=**'
         )
  from ranked r
  join public.bill_documents d on d.id = r.bill_document_id
  join public.bills b on b.id = r.bill_id
  order by r.rank desc;
$$;

revoke all on function public.refresh_bill_document_search(uuid[], text) from public, anon, authenticated;
grant execute on function public.refresh_bill_document_search(uuid[], text) to service_role;
revoke all on function public.search_bill_documents(text, text, text[], integer) from public, anon, authenticated;
grant execute on function public.search_bill_documents(text, text, text[], integer) to service_role;
