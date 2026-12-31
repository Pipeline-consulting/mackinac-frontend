-- PIP-1631: at most one active copy of an article, and the search function's
-- access written out.
--
-- 1. research_documents can hold several rows with the same (source,
--    article_id): the old, inactive copies of an article are kept so that old
--    chat links still open. Only one of them may be active. Nothing enforced
--    that. The RSS job looks for the active row and inserts one when it finds
--    none, so two runs at the same moment could both insert, and chat and the
--    Library would then show the article twice. This index makes the second
--    insert fail instead. Both databases hold 0 such pairs today (checked
--    2026-12-31), so the index builds cleanly.
--
--    "Active" is the same test the backend and search_research_documents use:
--    is_active is not false and stale_marked_for_removal is not true.
--
-- 2. search_research_documents was last replaced by 20261230120000 with
--    "create or replace", which keeps the grants of 20261224120000 only because
--    the arguments did not change. They are repeated here so the file says it.
--
-- To go back to the previous ranking of search_research_documents, re-apply the
-- function body of 20261224120000_search_research_documents.sql in a new
-- migration. To drop this index: drop index public.research_documents_active_article_unique.

create unique index research_documents_active_article_unique
  on public.research_documents (source, article_id)
  where article_id is not null
    and is_active is not false
    and stale_marked_for_removal is not true;

comment on index public.research_documents_active_article_unique is
  'PIP-1631: one active row per (source, article_id). Inactive and stale-marked copies are not limited.';

revoke all on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer)
  to service_role;

comment on function public.search_research_documents(text, text[], integer, boolean, text, text, integer, integer, integer) is
  'PIP-1631: ranked full-text search over research_documents for chat keyword search and the Library. Ranks at most p_candidates rows; total stops there. Any-word matches are picked by the weight of the rare words they hold. A word''s weight counts every row of the table, on purpose, so it does not change with p_source or p_source_id. At most 40 distinct words of the question are weighed. Previous body: 20261224120000.';
