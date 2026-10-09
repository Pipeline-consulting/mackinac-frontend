-- Make fiscal analysis keyword refresh idempotent under overlapping calls.
-- Delete still removes ids that no longer qualify. The insert upserts so a
-- concurrent refresh with the same ids cannot raise a primary-key error.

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
  where analysis_id = any (p_ids)
    and analysis_id not in (
      select a.id
      from public.fiscal_agency_analyses a
      where a.id = any (p_ids)
        and a.status = 'extracted'
        and coalesce(a.content, '') <> ''
    );

  insert into public.fiscal_agency_analysis_search (analysis_id, session, agency, tsv)
  select a.id, a.session, a.agency,
         to_tsvector(
           'english',
           left(concat_ws(' ', a.title, a.content), 900000)
         )
  from public.fiscal_agency_analyses a
  where a.id = any (p_ids)
    and a.status = 'extracted'
    and coalesce(a.content, '') <> ''
  on conflict (analysis_id) do update
    set session = excluded.session,
        agency = excluded.agency,
        tsv = excluded.tsv,
        refreshed_at = now();
  get diagnostics written = row_count;
  return written;
end;
$$;
