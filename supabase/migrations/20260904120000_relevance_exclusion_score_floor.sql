-- PIP-1086: topic exclusion is a near-zero score floor, not a hide.
--
-- PIP-978 stored excluded bills as is_excluded + score IS NULL and the feed
-- filtered them out. Product reversed that: every bill stays in the feed, and
-- an all-excluded-topic bill gets a fixed score of 1 so it is distinguishable
-- from unscored (null / no row) and from a genuine low model score
-- (is_excluded = false).
--
-- Apply on STAGING first, then promote to prod, before the backend that writes
-- score=1 on floored rows. Existing excluded rows are stamped to 1 so the new
-- check cannot fail; a stale-only rescore then rewrites mixed-topic bills.

alter table bill_relevance_scores
  drop constraint if exists bill_relevance_scores_score_state;

update bill_relevance_scores
   set score = 1
 where is_excluded
   and score is null;

alter table bill_relevance_scores
  add constraint bill_relevance_scores_score_state check (
    (is_excluded = true  and score = 1)
    or (is_excluded = false and score between 0 and 100)
  );

comment on column bill_relevance_scores.is_excluded is
  'PIP-1086: every assigned topic is on the always-exclude list. Bill stays in the feed with score=1; not a hide.';
comment on column bill_relevance_scores.exclusion_topics is
  'Website topics that triggered the score floor (audit trail).';
comment on column bill_relevance_scores.exclusion_rule is
  'no_always — which gate rule floored the score. Legacy no_unless_only rows may remain until rescore.';
comment on column bills.relevance_excluded is
  'Denormalised mirror of bill_relevance_scores.is_excluded. Kept for UI distinction; the default feed does not filter on it (PIP-1086).';
