-- Two list functions and two small indexes for corpus reads (PIP-1631).
--
-- The API returns at most 1,000 rows per request, so a caller that needs one
-- value from each of tens of thousands of rows would page 40+ times. Each
-- function below returns the whole list as one array instead. The app calls
-- them only when CORPUS_STORE is dual or supabase.

-- Every MCL section number in the corpus. Bill relevance (c3) checks which
-- sections a bill touches against this set
-- (scripts/relevance/scoring.py load_engaged_mcl_set).
create function public.engaged_mcl_sections(p_source text)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(distinct d.section_number), array[]::text[])
  from public.research_documents d
  where d.source = p_source
    and d.section_number is not null
    and d.section_number <> '';
$$;

comment on function public.engaged_mcl_sections(text) is
  'PIP-1631: every distinct, non-empty section_number of one source, as one array.';

-- The acts whose description holds a name, e.g. 'revised school code' ->
-- {'Act 451 of 1976'} (backend/search_tools.py _resolve_act_names_to_filters).
-- A plain, case-insensitive "contains": the Mongo query escaped the name
-- before using it as a regex.
create function public.distinct_act_documents(p_source text, p_name text)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(distinct d.act_document), array[]::text[])
  from public.research_documents d
  where d.source = p_source
    and d.act_document is not null
    and p_name <> ''
    and strpos(lower(d.act_description), lower(p_name)) > 0;
$$;

comment on function public.distinct_act_documents(text, text) is
  'PIP-1631: distinct act_document values of one source whose act_description contains p_name (case-insensitive).';

revoke all on function public.engaged_mcl_sections(text) from public, anon, authenticated;
revoke all on function public.distinct_act_documents(text, text) from public, anon, authenticated;
grant execute on function public.engaged_mcl_sections(text) to service_role;
grant execute on function public.distinct_act_documents(text, text) to service_role;

-- Chat looks up a Constitution article or an MCL chapter without naming the
-- source (search_similar_tool, branch 3). The existing chapter index starts
-- with source_id, so that lookup read the whole table: 2.2 s on production.
create index research_documents_article_number_idx
  on public.research_documents (article_number)
  where article_number is not null;
create index research_documents_chapter_only_idx
  on public.research_documents (chapter)
  where chapter is not null;
