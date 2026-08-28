-- PR review follow-ups on the PIP-978 exclusion gate.
--
-- 1. Make bills.relevance_excluded structurally consistent with
--    bill_relevance_scores.is_excluded, instead of relying on the scorer
--    issuing two separate requests.
-- 2. Stop exposing Michael's internal editorial notes to anonymous readers.
--
-- Apply on STAGING first, then promote to prod. (In this workspace production
-- is the only database that can take a migration — see docs/todos.md §1.)

-- ---------------------------------------------------------------------------
-- 1. Mirror is_excluded into bills, in the same transaction
-- ---------------------------------------------------------------------------
-- scoring.upsert_score previously wrote bill_relevance_scores and then updated
-- bills in a second PostgREST request. If the second failed, the feed was
-- permanently wrong: the router's cached-row early return finds the score
-- already present and never repairs the flag. A trigger closes that window and
-- cannot be bypassed by a future caller that forgets the second write.

create or replace function sync_relevance_excluded()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update bills
     set relevance_excluded = new.is_excluded
   where id = new.bill_id
     and relevance_excluded is distinct from new.is_excluded;
  return new;
end;
$$;

comment on function sync_relevance_excluded() is
  'PIP-978: keeps bills.relevance_excluded in step with bill_relevance_scores.is_excluded atomically.';

drop trigger if exists bill_relevance_scores_sync_excluded on bill_relevance_scores;
create trigger bill_relevance_scores_sync_excluded
  after insert or update of is_excluded on bill_relevance_scores
  for each row execute function sync_relevance_excluded();

-- Deleting a score row must not strand a bill as invisible. bills -> scores is
-- ON DELETE CASCADE, so this fires when a score is cleared on its own (e.g. a
-- re-score wipe), not when the bill itself goes away.
create or replace function clear_relevance_excluded()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update bills
     set relevance_excluded = false
   where id = old.bill_id
     and relevance_excluded;
  return old;
end;
$$;

comment on function clear_relevance_excluded() is
  'PIP-978: an excluded bill must not stay hidden once its score row is deleted.';

drop trigger if exists bill_relevance_scores_clear_excluded on bill_relevance_scores;
create trigger bill_relevance_scores_clear_excluded
  after delete on bill_relevance_scores
  for each row execute function clear_relevance_excluded();

-- One-time reconcile for anything written before the trigger existed.
-- Idempotent, and a no-op today (48 score rows, none excluded).
update bills b
   set relevance_excluded = s.is_excluded
  from bill_relevance_scores s
 where s.bill_id = b.id
   and b.relevance_excluded is distinct from s.is_excluded;

-- ---------------------------------------------------------------------------
-- 2. mackinac_topic_stance — service-role only
-- ---------------------------------------------------------------------------
-- The `notes` column holds Michael Van Beek's verbatim internal commentary on
-- what Mackinac does and does not engage on, attributed to him by name. The
-- public read policy was copied from mv_prefix_website_topic_map, but that
-- table holds only topic labels — no editorial opinion.
--
-- Safe to drop: nothing in the browser reads this table (the frontend only
-- carries its generated type), and the scorer authenticates with the
-- service-role key, which bypasses RLS entirely.
--
-- mv_category_website_topic_map deliberately keeps its public policy — it is
-- taxonomy, and carries no opinion.

drop policy if exists "mackinac_topic_stance is publicly readable"
  on mackinac_topic_stance;

-- RLS stays enabled with no SELECT policy: anon and authenticated read nothing,
-- service role is unaffected.
