-- PIP-1323: "Most relevant first" lists bills shown as "Not enough data" after
-- every scored bill. That badge shows when a bill is not excluded and its
-- data_completeness is below 0.4 (LOW_COMPLETENESS_THRESHOLD in
-- RelevanceBadge.tsx). Such bills keep a numeric score, often 95+, so ordering
-- by score alone put them at the top.
--
-- PostgREST cannot order by an expression, so the feed orders by this stored
-- flag first, then by score. Excluded bills ("Out of scope") are left out of the
-- flag so they stay in the scored group at their floor score of 1. A row with
-- no score shows as unscored on the card, so its flag is NULL and it sorts with
-- the unscored bills.
--
-- Every writer of this table sends an explicit column list, so a generated
-- column needs no writer changes. The table is small (about 4,700 rows), so the
-- rewrite this triggers is brief.
--
-- Apply before the PIP-1323 frontend ships. The frontend works without the
-- column (it falls back to ordering by score) but only sorts these bills last
-- once the column exists.
ALTER TABLE public.bill_relevance_scores
  ADD COLUMN IF NOT EXISTS not_enough_data boolean
  GENERATED ALWAYS AS (
    CASE WHEN score IS NULL THEN NULL
         ELSE NOT is_excluded AND data_completeness < 0.4
    END
  ) STORED;

COMMENT ON COLUMN public.bill_relevance_scores.not_enough_data IS
  'PIP-1323: true when the feed shows "Not enough data" (scored, not excluded, data_completeness < 0.4). Relevance sorts order by it before score.';
