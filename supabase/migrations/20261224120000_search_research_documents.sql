-- Full-text search over research_documents (PIP-1631).
--
-- Replaces the two Atlas Search queries the app runs on the Mongo corpus:
-- chat keyword search (backend/search_tools.py keyword_search_stage) and the
-- Library search box (GET /sources/{id}/search). The app calls this only when
-- CORPUS_STORE is dual or supabase; creating it changes nothing by itself.
--
-- Arguments mirror keyword_search_stage:
--   q           the words to search for
--   phrases     quoted phrases that must appear in that word order (PIP-1644)
--   slop        1 = also accept one extra word inside a phrase
--   any_phrase  true = one of the phrases is enough ("A" OR "B")
--   p_source / p_source_id   keep one source's documents
--
-- Why candidates are capped: ranking reads each matching row's whole
-- search_tsv. On production, counting every match of a broad query took 12.9 s
-- and ranking 1,000 matches took 0.8-1.9 s. So at most p_candidates rows are
-- ranked, and "total" stops at that number.
--
-- Which rows fill the cap (so the cap keeps the best ones, not random ones):
--   1. every word in the title or citation (section number, chapter, rule
--      number, opinion label, article number)
--   2. every word anywhere in the document
--   3. any word anywhere (Atlas "text" matched any term)
-- With phrases there is one tier: the phrases are required, and q only ranks.
--
-- Tier 1 has its own small index (research_documents_head_tsv_idx). search_tsv
-- does hold title and citation as weights A and B, but a GIN index cannot
-- filter by weight: asking it for '3':AB made Postgres open every document
-- with a "3" anywhere in its text (7.6 s on production for the Library search
-- of "3" in Compiled Laws, which the search box sends while a user types
-- "380.1284"). The new index covers only the short fields; computing them for
-- all 90,516 rows took 1.1 s on production, so building it fits well inside
-- the 2-minute statement timeout that ruled out indexing body text this way.
--
-- Postgres stems words and drops stop words ("think and do" is indexed as
-- just "think"), so the index alone cannot prove a phrase. Phrase candidates
-- from the index are therefore checked against the title and body text with a
-- regex built from the phrase's words: same order, punctuation between words
-- ignored, and up to "slop" extra words between two of them. That is the rule
-- phrase_pattern() in backend/search_tools.py applies. A phrase made only of
-- stop words has nothing to look up in the index and matches nothing.
--
-- Inactive and stale-marked article copies never come back: they are kept
-- only so old chat links still open.

-- Title and citation tokens of one document, as in weights A and B of
-- search_tsv (research_documents_set_search_tsv). Immutable so it can be
-- indexed: text || text instead of concat_ws, which is only stable.
create function public.research_documents_head_tsv(
  title text,
  section_number text,
  chapter text,
  rule_start text,
  opinion_label text,
  article_number text
)
returns tsvector
language sql
immutable
parallel safe
set search_path = ''
as $$
  select setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A')
      || setweight(to_tsvector('simple'::regconfig,
           coalesce(section_number, '') || ' ' || coalesce(chapter, '') || ' ' ||
           coalesce(rule_start, '') || ' ' || coalesce(opinion_label, '') || ' ' ||
           coalesce(article_number, '')), 'B');
$$;

revoke all on function public.research_documents_head_tsv(text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.research_documents_head_tsv(text, text, text, text, text, text)
  to service_role;

create index research_documents_head_tsv_idx
  on public.research_documents using gin (
    (public.research_documents_head_tsv(
      title, section_number, chapter, rule_start, opinion_label, article_number))
  );

create function public.search_research_documents(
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
      select d.id, d.search_tsv, 1 as tier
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
      select d.id, d.search_tsv, 2 as tier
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
    loose as (
      select d.id, d.search_tsv, 3 as tier
      from public.research_documents d
      where words_any::text <> words_all::text
        and d.search_tsv @@ words_any
        and not d.search_tsv @@ words_all
        and (p_source is null or d.source = p_source)
        and (p_source_id is null or d.source_id = p_source_id)
        and d.is_active is not false
        and d.stale_marked_for_removal is not true
      limit greatest(cap - (select count(*) from head) - (select count(*) from body), 0)
    ),
    c as (
      select * from head union all select * from body union all select * from loose
    )
    select c.id, ts_rank(c.search_tsv, words_any, 1) as rank,
           (select count(*) from c)::integer as total
    from c
    order by c.tier, rank desc, c.id
    offset greatest(coalesce(p_offset, 0), 0)
    limit greatest(coalesce(p_limit, 20), 0);
end;
$$;

comment on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer) is
  'PIP-1631: ranked full-text search over research_documents for chat keyword search and the Library. Ranks at most p_candidates rows; total stops there.';

revoke all on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer)
  to service_role;
