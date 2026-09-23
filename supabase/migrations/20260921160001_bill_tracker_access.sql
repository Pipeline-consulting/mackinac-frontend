-- PIP-1126: Bill Tracker is admin or bill_tracker only.
-- Relies on app_role.bill_tracker from 20260921160000_add_bill_tracker_role.

CREATE OR REPLACE FUNCTION public.can_access_bill_tracker(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'admin')
      OR public.has_role(_user_id, 'bill_tracker');
$$;

COMMENT ON FUNCTION public.can_access_bill_tracker(uuid) IS
  'True when the user is admin or has the bill_tracker role (PIP-1126).';

-- ---------------------------------------------------------------------------
-- bills / history / documents — were publicly readable
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "bills are publicly readable" ON public.bills;
DROP POLICY IF EXISTS "bill history is publicly readable" ON public.bill_status_history;
DROP POLICY IF EXISTS "bill documents are publicly readable" ON public.bill_documents;

CREATE POLICY "bills readable by bill tracker"
  ON public.bills FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill history readable by bill tracker"
  ON public.bill_status_history FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill documents readable by bill tracker"
  ON public.bill_documents FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

-- ---------------------------------------------------------------------------
-- scores / MichiganVotes / density cache — were publicly readable
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "bill_michiganvotes is publicly readable" ON public.bill_michiganvotes;
DROP POLICY IF EXISTS "bill_relevance_scores is publicly readable" ON public.bill_relevance_scores;
DROP POLICY IF EXISTS "bill_relevance_density_cache is publicly readable" ON public.bill_relevance_density_cache;

CREATE POLICY "bill_michiganvotes readable by bill tracker"
  ON public.bill_michiganvotes FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_relevance_scores readable by bill tracker"
  ON public.bill_relevance_scores FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_relevance_density_cache readable by bill tracker"
  ON public.bill_relevance_density_cache FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

-- ---------------------------------------------------------------------------
-- generated summaries / AI suggestions — were any-authenticated SELECT
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "bill_generated_summaries readable by authenticated" ON public.bill_generated_summaries;
DROP POLICY IF EXISTS "ai_position_suggestions readable by authenticated" ON public.ai_position_suggestions;

CREATE POLICY "bill_generated_summaries readable by bill tracker"
  ON public.bill_generated_summaries FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "ai_position_suggestions readable by bill tracker"
  ON public.ai_position_suggestions FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

-- ---------------------------------------------------------------------------
-- mcpp_positions / bill_notes — were any-authenticated CRUD
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "mcpp_positions readable by authenticated" ON public.mcpp_positions;
DROP POLICY IF EXISTS "mcpp_positions insertable by authenticated" ON public.mcpp_positions;
DROP POLICY IF EXISTS "mcpp_positions updatable by authenticated" ON public.mcpp_positions;
DROP POLICY IF EXISTS "mcpp_positions deletable by authenticated" ON public.mcpp_positions;

CREATE POLICY "mcpp_positions readable by bill tracker"
  ON public.mcpp_positions FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "mcpp_positions insertable by bill tracker"
  ON public.mcpp_positions FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "mcpp_positions updatable by bill tracker"
  ON public.mcpp_positions FOR UPDATE
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()))
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "mcpp_positions deletable by bill tracker"
  ON public.mcpp_positions FOR DELETE
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

DROP POLICY IF EXISTS "bill_notes readable by authenticated" ON public.bill_notes;
DROP POLICY IF EXISTS "bill_notes insertable by authenticated" ON public.bill_notes;
DROP POLICY IF EXISTS "bill_notes updatable by authenticated" ON public.bill_notes;
DROP POLICY IF EXISTS "bill_notes deletable by authenticated" ON public.bill_notes;

CREATE POLICY "bill_notes readable by bill tracker"
  ON public.bill_notes FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_notes insertable by bill tracker"
  ON public.bill_notes FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_notes updatable by bill tracker"
  ON public.bill_notes FOR UPDATE
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()))
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_notes deletable by bill tracker"
  ON public.bill_notes FOR DELETE
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

-- ---------------------------------------------------------------------------
-- experts / expert requests — were any-authenticated
-- Anonymous access stays on get/submit-expert-response (service role).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "bill_experts readable by authenticated" ON public.bill_experts;
DROP POLICY IF EXISTS "bill_experts insertable by authenticated" ON public.bill_experts;
DROP POLICY IF EXISTS "bill_experts updatable by authenticated" ON public.bill_experts;

CREATE POLICY "bill_experts readable by bill tracker"
  ON public.bill_experts FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_experts insertable by bill tracker"
  ON public.bill_experts FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_experts updatable by bill tracker"
  ON public.bill_experts FOR UPDATE
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()))
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

DROP POLICY IF EXISTS "bill_expert_requests readable by authenticated" ON public.bill_expert_requests;
DROP POLICY IF EXISTS "bill_expert_requests insertable by authenticated" ON public.bill_expert_requests;
DROP POLICY IF EXISTS "bill_expert_requests updatable by authenticated" ON public.bill_expert_requests;

CREATE POLICY "bill_expert_requests readable by bill tracker"
  ON public.bill_expert_requests FOR SELECT
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_expert_requests insertable by bill tracker"
  ON public.bill_expert_requests FOR INSERT
  TO authenticated
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

CREATE POLICY "bill_expert_requests updatable by bill tracker"
  ON public.bill_expert_requests FOR UPDATE
  TO authenticated
  USING (public.can_access_bill_tracker(auth.uid()))
  WITH CHECK (public.can_access_bill_tracker(auth.uid()));

-- legislative_cycles is security_invoker and follows bills RLS.
REVOKE SELECT ON public.legislative_cycles FROM anon;

-- Invoker-rights aggregate; unauthorized authenticated callers get empty rows.
REVOKE EXECUTE ON FUNCTION public.bill_relevance_topic_counts() FROM anon;
