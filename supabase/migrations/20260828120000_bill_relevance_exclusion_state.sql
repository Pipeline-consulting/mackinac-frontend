-- Teach the schema the difference between "scored low" and "excluded".
--
-- PIP-978: bills on always-exclude topics must leave the feed entirely, not
-- appear with a low score. A 30 still shows up, just further down; and an
-- excluded bill wearing a number invites someone to "fix" it by tuning weights.
-- So the state is structural: excluded => score IS NULL, enforced by a check.
--
-- Also denormalises the flag onto bills so the feed can filter on a plain
-- column. PostgREST filters on an embedded to-one resource filter the EMBED,
-- not the parent rows, and `!inner` would drop every unscored bill — which is
-- currently ~99.9% of them. bills.relevance_excluded is written by the same
-- service-role job that upserts bill_relevance_scores (scoring.upsert_score),
-- so the two always move together.
--
-- Safe to apply: only 48 bill_relevance_scores rows exist, all non-excluded,
-- so the backfill below is a no-op in practice and the new check cannot fail.
--
-- Apply on STAGING first, then promote to prod.

-- ---------------------------------------------------------------------------
-- bill_relevance_scores — exclusion state
-- ---------------------------------------------------------------------------
alter table bill_relevance_scores
  add column if not exists is_excluded      boolean not null default false,
  add column if not exists exclusion_topics text[]  not null default '{}',
  add column if not exists exclusion_rule   text;

comment on column bill_relevance_scores.is_excluded is
  'PIP-978: bill sits on an always-exclude topic. Hidden from the feed; score is null, never a low number.';
comment on column bill_relevance_scores.exclusion_topics is
  'Website topics that triggered the exclusion (audit trail).';
comment on column bill_relevance_scores.exclusion_rule is
  'no_always | no_unless_only — which gate rule fired.';

-- score becomes nullable so exclusion cannot masquerade as a low score.
alter table bill_relevance_scores alter column score drop not null;

alter table bill_relevance_scores
  drop constraint if exists bill_relevance_scores_score_check;

alter table bill_relevance_scores
  add constraint bill_relevance_scores_score_state check (
    (is_excluded = true  and score is null)
    or (is_excluded = false and score between 0 and 100)
  );

alter table bill_relevance_scores
  add constraint bill_relevance_scores_exclusion_rule check (
    exclusion_rule is null
    or exclusion_rule in ('no_always', 'no_unless_only')
  );

create index if not exists bill_relevance_scores_excluded_idx
  on bill_relevance_scores (is_excluded)
  where is_excluded = true;

-- ---------------------------------------------------------------------------
-- bills — denormalised feed filter
-- ---------------------------------------------------------------------------
alter table bills
  add column if not exists relevance_excluded boolean not null default false;

comment on column bills.relevance_excluded is
  'PIP-978 denormalised mirror of bill_relevance_scores.is_excluded, for feed filtering. Written by the relevance scorer; bill_relevance_scores holds the reason.';

create index if not exists bills_relevance_excluded_idx
  on bills (relevance_excluded)
  where relevance_excluded = true;

-- Reconcile any pre-existing rows (no-op today: 48 rows, none excluded).
update bills b
   set relevance_excluded = s.is_excluded
  from bill_relevance_scores s
 where s.bill_id = b.id
   and b.relevance_excluded is distinct from s.is_excluded;
