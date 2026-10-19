-- PIP-1352: add "unimportant" as a fourth priority value.
--
-- Michael Van Beek asked for a way to separate bills with no impact from bills
-- that matter but are low priority. Quorum already had this value; the Quorum
-- import (PIP-1078) holds 2,937 of them in quorum_position_history
-- (label_tier = 'unimportant'). That table is training history and stays as it
-- is, so nothing here rewrites data. The code that reads priority later
-- (PIP-1131) gets `unimportant` as its own value, separate from low and NULL.
--
-- Two CHECK constraints list the allowed priorities. Both are replaced with the
-- same list plus 'unimportant'. Existing rows all satisfy the wider list, so
-- the re-validation is a plain scan of two small tables and rewrites nothing.
--
-- No RLS or trigger reads priority. Position, Watch and visibility are
-- untouched: this migration changes which priority strings are accepted, nothing
-- else.
--
-- Apply before the PIP-1352 frontend ships, then deploy the edge functions
-- submit-expert-response and send-expert-request.
ALTER TABLE public.mcpp_positions
  DROP CONSTRAINT IF EXISTS mcpp_positions_priority_check,
  ADD CONSTRAINT mcpp_positions_priority_check
    CHECK (priority IS NULL OR priority IN ('high', 'medium', 'low', 'unimportant'));

ALTER TABLE public.bill_expert_requests
  DROP CONSTRAINT IF EXISTS bill_expert_requests_response_priority_check,
  ADD CONSTRAINT bill_expert_requests_response_priority_check
    CHECK (response_priority IS NULL OR response_priority IN ('high', 'medium', 'low', 'unimportant'));
