-- PIP-1631: in search_research_documents, a document whose own number is the
-- query comes first.
--
-- Searching the Library for "380.1284" listed MCL 388.1760 above MCL 380.1284.
-- Both are in tier 1 (every query word is in the title or a citation field):
-- 388.1760 because its title names "MCL 380.1284b", which Postgres reads as the
-- words 380.1284 and b. Inside tier 1 the rows were ordered by ts_rank alone,
-- and the short section that repeats the number scored higher than the section
-- itself.
--
-- Tier 1 now has its own order before ts_rank:
--   2  the query equals the row's section_number, rule_start, article_number
--      or opinion_label (case and outer spaces ignored)
--   1  every query word is in those citation fields ("380.1284" also finds
--      380.1284a and 380.1284b this way)
--   0  the match is in the title
-- chapter is left out on purpose: thousands of sections share a chapter number.
--
-- Nothing else changes: which rows are found, the tiers, tiers 2 and 3, the
-- phrase path, rank, total, the arguments and the grants. The body below is
-- 20261230120000's with only the "head" step changed. To go back, re-apply
-- that file's function body in a new migration.

create or replace function public.search_research_documents(
  q text,
  phrases text[] default null,
  slop integer default 0,
  any_phrase boolean default false,
  p_source text default null,
  p_source_id text default null,
  p_offset integer default 0,
  p_limit integer default 20,
  p_candidates integer default 1000
)
returns table (id text, rank real, total integer)
language plpgsql
stable
set search_path = ''
as $$
declare
  cap integer := least(greatest(coalesce(p_candidates, 1000), 1), 5000);
  words_all tsquery;
  words_any tsquery;
  required tsquery;
  ranker tsquery;
  one tsquery;
  phrase text;
  words text[];
  patterns text[] := array[]::text[];
  gap text := '\W+' || case when slop > 0 then '(?:\w+\W+){0,' || slop || '}' else '' end;
begin
  if btrim(coalesce(q, '')) <> '' then
    words_all := plainto_tsquery('english'::regconfig, q);
  end if;
  if words_all is not null and numnode(words_all) > 0 then
    -- 'school' & 'year' -> 'school' | 'year'
    words_any := replace(words_all::text, ' & ', ' | ')::tsquery;
  end if;

  if coalesce(array_length(phrases, 1), 0) > 0 then
    foreach phrase in array phrases loop
      words := array(select w from regexp_split_to_table(phrase, '\W+') as w where w <> '');
      one := case when cardinality(words) > 0
                  then phraseto_tsquery('english'::regconfig, phrase) end;
      if one is null or numnode(one) = 0 then
        -- Nothing to look up. Fatal when every phrase is required.
        if any_phrase then
          continue;
        end if;
        return;
      end if;
      if slop > 0 then
        one := one || replace(one::text, '<->', '<2>')::tsquery;
      end if;
      patterns := patterns || ('\m' || array_to_string(words, gap) || '\M');
      required := case
        when required is null then one
        when any_phrase then required || one
        else required && one
      end;
    end loop;
    if required is null then
      return;
    end if;

    ranker := case when words_any is null then required else required || words_any end;
    return query
      with likely as (
        select d.id, d.search_tsv, d.title, d.content, d.text_content
        from public.research_documents d
        where d.search_tsv @@ required
          and (p_source is null or d.source = p_source)
          and (p_source_id is null or d.source_id = p_source_id)
          and d.is_active is not false
          and d.stale_marked_for_removal is not true
        limit cap * 5
      ),
      c as (
        select l.id, l.search_tsv
        from likely l
        where case when any_phrase
          then (select bool_or(l.title ~* p or l.content ~* p or l.text_content ~* p)
                from unnest(patterns) as p)
          else (select bool_and(coalesce(l.title ~* p or l.content ~* p or l.text_content ~* p, false))
                from unnest(patterns) as p)
        end
        limit cap
      )
      select c.id, ts_rank(c.search_tsv, ranker, 1) as rank,
             (select count(*) from c)::integer as total
      from c
      order by rank desc, c.id
      offset greatest(coalesce(p_offset, 0), 0)
      limit greatest(coalesce(p_limit, 20), 0);
    return;
  end if;

  if words_all is null or numnode(words_all) = 0 then
    return;
  end if;

  return query
    with head as (
      -- Within tier 1: a row whose own number is the query comes first, then
      -- rows whose numbers hold every word, then rows that match by title.
      select d.id, d.search_tsv, 1 as tier,
             (case
                when lower(btrim(q)) in (lower(d.section_number), lower(d.rule_start),
                                         lower(d.article_number), lower(d.opinion_label)) then 2
                when to_tsvector('simple'::regconfig,
                       coalesce(d.section_number, '') || ' ' || coalesce(d.rule_start, '') || ' ' ||
                       coalesce(d.opinion_label, '') || ' ' || coalesce(d.article_number, '')) @@ words_all then 1
                else 0
              end)::double precision as score
      from public.research_documents d
      where public.research_documents_head_tsv(
              d.title, d.section_number, d.chapter, d.rule_start, d.opinion_label, d.article_number) @@ words_all
        and (p_source is null or d.source = p_source)
        and (p_source_id is null or d.source_id = p_source_id)
        and d.is_active is not false
        and d.stale_marked_for_removal is not true
      limit cap
    ),
    body as (
      select d.id, d.search_tsv, 2 as tier, 0::double precision as score
      from public.research_documents d
      where d.search_tsv @@ words_all
        and not public.research_documents_head_tsv(
              d.title, d.section_number, d.chapter, d.rule_start, d.opinion_label, d.article_number) @@ words_all
        and (p_source is null or d.source = p_source)
        and (p_source_id is null or d.source_id = p_source_id)
        and d.is_active is not false
        and d.stale_marked_for_removal is not true
      limit greatest(cap - (select count(*) from head), 0)
    ),
    room as (
      select greatest(cap - (select count(*) from head) - (select count(*) from body), 0)::integer as n
    ),
    -- Tier 3: the query's words one by one, each with a weight that grows as
    -- the word gets rarer. No rows when the cap is already full or the query
    -- is a single word.
    lex as (
      select w.lq,
             ln(1 + 100000.0 / greatest((
               select count(*) from (
                 select 1 from public.research_documents d
                 where d.search_tsv @@ w.lq
                 limit 20001) as counted), 1)) as weight
      from (
        select format('%L', l.lexeme)::tsquery as lq
        from unnest(tsvector_to_array(to_tsvector('english'::regconfig, q))) as l(lexeme)
        where strpos(l.lexeme, chr(92)) = 0
        limit 40
      ) as w
      where words_any::text <> words_all::text
        and (select n from room) > 0
    ),
    picks as (
      select x.id, l.weight
      from lex l
      cross join lateral (
        select d.id
        from public.research_documents d
        where d.search_tsv @@ l.lq
          and (p_source is null or d.source = p_source)
          and (p_source_id is null or d.source_id = p_source_id)
          and d.is_active is not false
          and d.stale_marked_for_removal is not true
        limit 5000
      ) as x
      union all
      select x.id, 2 * l.weight
      from lex l
      cross join lateral (
        select d.id
        from public.research_documents d
        where public.research_documents_head_tsv(
                d.title, d.section_number, d.chapter, d.rule_start, d.opinion_label, d.article_number) @@ l.lq
          and (p_source is null or d.source = p_source)
          and (p_source_id is null or d.source_id = p_source_id)
          and d.is_active is not false
          and d.stale_marked_for_removal is not true
        limit 5000
      ) as x
    ),
    likely as (
      select pk.id
      from picks pk
      group by pk.id
      order by sum(pk.weight) desc, pk.id
      limit (select n from room)
    ),
    loose as (
      select d.id, d.search_tsv, 3 as tier,
             (select coalesce(sum(l.weight) filter (where d.search_tsv @@ l.lq), 0)
                       / (1 + 0.5 * ln(1 + length(d.search_tsv) / 300.0))
                     + 2 * coalesce(sum(l.weight) filter (where public.research_documents_head_tsv(
                         d.title, d.section_number, d.chapter, d.rule_start, d.opinion_label, d.article_number) @@ l.lq), 0)
              from lex l)::double precision as score
      from likely k
      join public.research_documents d on d.id = k.id
      where not d.search_tsv @@ words_all
    ),
    c as (
      select * from head union all select * from body union all select * from loose
    )
    select c.id, ts_rank(c.search_tsv, words_any, 1) as rank,
           (select count(*) from c)::integer as total
    from c
    order by c.tier, c.score desc, rank desc, c.id
    offset greatest(coalesce(p_offset, 0), 0)
    limit greatest(coalesce(p_limit, 20), 0);
end;
$$;

comment on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer) is
  'PIP-1631: ranked full-text search over research_documents for chat keyword search and the Library. Ranks at most p_candidates rows; total stops there. Among rows that hold every word in the title or a citation field, a row whose own number is the query comes first. Any-word matches are picked by the weight of the rare words they hold. A word''s weight counts every row of the table, on purpose, so it does not change with p_source or p_source_id. At most 40 distinct words of the question are weighed. Previous body: 20261230120000.';

revoke all on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer)
  to service_role;
