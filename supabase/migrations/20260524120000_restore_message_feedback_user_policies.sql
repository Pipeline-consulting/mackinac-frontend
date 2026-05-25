-- Restore user SELECT/UPDATE on message_feedback.
-- Migration 20251118173334 limited UPDATE to admins (for resolving feedback) and
-- removed user SELECT, which broke insert().select() and comment submission.

CREATE POLICY "Users can view their own feedback"
  ON public.message_feedback
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own feedback"
  ON public.message_feedback
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
