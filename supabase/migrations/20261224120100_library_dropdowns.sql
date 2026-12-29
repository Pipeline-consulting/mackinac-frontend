-- Library dropdown lists from research_documents (PIP-1631).
--
-- POST /sources/{id}/dropdowns runs up to three Mongo $group queries per
-- request (chapters -> statutes -> sections for Compiled Laws; departments ->
-- bureaus -> rules for Admin Code). This function returns the same lists in
-- one call. The app calls it only when CORPUS_STORE is dual or supabase.
--
-- p_kind is 'mcl' or 'mac' (the API decides from the source name). A level is
-- filled only when the level above it was chosen, as in the route; every key
-- is always present.
--
-- Mongo's $first without a sort picks an arbitrary document, so the statute
-- description and a title's section number could change between calls. Here
-- it is always the row with the lowest id. Text columns are COLLATE "C", so
-- "order by" matches Mongo's binary string order.

create function public.library_dropdowns(
  p_source_id text,
  p_kind text,
  p_chapter text default null,
  p_statute text default null,
  p_department text default null,
  p_bureau text default null
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'chapters', case when p_kind = 'mcl' then coalesce((
      select jsonb_agg(jsonb_build_object('chapter', g.chapter, 'count', g.n) order by g.chapter)
      from (
        select d.chapter, count(*) as n
        from public.research_documents d
        where d.source_id = p_source_id and d.chapter is not null
        group by d.chapter
      ) g), '[]'::jsonb) else '[]'::jsonb end,
    'statutes', case when p_kind = 'mcl' and p_chapter is not null then coalesce((
      select jsonb_agg(jsonb_build_object(
               'statute', g.act_document, 'description', g.description, 'count', g.n)
             order by g.act_document)
      from (
        select d.act_document,
               (array_agg(d.act_description order by d.id))[1] as description,
               count(*) as n
        from public.research_documents d
        where d.source_id = p_source_id and d.chapter = p_chapter
          and d.act_document is not null
        group by d.act_document
      ) g), '[]'::jsonb) else '[]'::jsonb end,
    'sections', case when p_kind = 'mcl' and p_chapter is not null and p_statute is not null then coalesce((
      select jsonb_agg(jsonb_build_object('title', g.title, 'section_number', g.section_number)
             order by g.section_number nulls first, g.title)
      from (
        select d.title, (array_agg(d.section_number order by d.id))[1] as section_number
        from public.research_documents d
        where d.source_id = p_source_id and d.chapter = p_chapter
          and d.act_document = p_statute and d.title is not null
        group by d.title
      ) g), '[]'::jsonb) else '[]'::jsonb end,
    'departments', case when p_kind = 'mac' then coalesce((
      select jsonb_agg(jsonb_build_object('department', g.department, 'count', g.n) order by g.department)
      from (
        select d.department, count(*) as n
        from public.research_documents d
        where d.source_id = p_source_id and d.department is not null
        group by d.department
      ) g), '[]'::jsonb) else '[]'::jsonb end,
    'bureaus', case when p_kind = 'mac' and p_department is not null then coalesce((
      select jsonb_agg(jsonb_build_object('bureau', g.bureau, 'count', g.n) order by g.bureau)
      from (
        select d.bureau, count(*) as n
        from public.research_documents d
        where d.source_id = p_source_id and d.department = p_department
          and d.bureau is not null
        group by d.bureau
      ) g), '[]'::jsonb) else '[]'::jsonb end,
    'rules', case when p_kind = 'mac' and p_department is not null and p_bureau is not null then coalesce((
      select jsonb_agg(jsonb_build_object('title', g.title, 'start', g.rule_start, 'end', g.rule_end)
             order by g.rule_start nulls first, g.title)
      from (
        select d.title,
               (array_agg(d.rule_start order by d.id))[1] as rule_start,
               (array_agg(d.rule_end order by d.id))[1] as rule_end
        from public.research_documents d
        where d.source_id = p_source_id and d.department = p_department
          and d.bureau = p_bureau and d.title is not null
        group by d.title
      ) g), '[]'::jsonb) else '[]'::jsonb end
  );
$$;

comment on function public.library_dropdowns(text, text, text, text, text, text) is
  'PIP-1631: the Library dropdown lists (chapters/statutes/sections or departments/bureaus/rules) for one source, in one call and in a fixed order.';

revoke all on function public.library_dropdowns(text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.library_dropdowns(text, text, text, text, text, text)
  to service_role;
