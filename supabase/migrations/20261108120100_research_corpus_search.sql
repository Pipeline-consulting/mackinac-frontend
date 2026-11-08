-- Full-text search column for research_documents (PIP-1503, stage A2).
--
-- Replaces the Atlas Search index mackinac_research_index once the app moves
-- (stage D). The search function itself comes with the stage C/D store code;
-- this migration only adds the column and its index.
--
-- Apply BEFORE the first copy. The project's 2-minute statement_timeout
-- cannot build a GIN index over a filled table (see
-- 20261009100000_bill_documents_full_text_search.sql), so the index is
-- created while research_documents is still empty and then maintained row
-- by row as the copy inserts. If rows were copied first, this migration would
-- still succeed, but those rows would keep a null search_tsv (the trigger
-- only fires on later writes) and never match a search; filling them would
-- be a full-table update that hits the same timeout.
--
-- A trigger fills the column instead of a generated column: changing the
-- weighting later is a function replace plus a batched re-touch, not a
-- full-table rewrite that would hit the same timeout.

alter table public.research_documents add column search_tsv tsvector;

comment on column public.research_documents.search_tsv is
  'PIP-1503: weighted full-text vector. A = title; B = citation tokens (section number, chapter, rule start, opinion label, article number); C = body text (first 400k chars).';

create function public.research_documents_set_search_tsv()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_tsv :=
    setweight(to_tsvector('english'::regconfig, coalesce(new.title, '')), 'A')
    || setweight(to_tsvector('simple'::regconfig, concat_ws(' ',
         new.section_number, new.chapter, new.rule_start,
         new.opinion_label, new.article_number)), 'B')
    -- Admin Code has no content field; its body is text_content.
    || setweight(to_tsvector('english'::regconfig,
         left(coalesce(new.content, new.text_content, ''), 400000)), 'C');
  return new;
end;
$$;

revoke all on function public.research_documents_set_search_tsv() from public, anon, authenticated;

create trigger research_documents_search_tsv
  before insert or update of title, content, text_content, section_number,
    chapter, rule_start, opinion_label, article_number
  on public.research_documents
  for each row execute function public.research_documents_set_search_tsv();

create index research_documents_search_tsv_idx
  on public.research_documents using gin (search_tsv);
