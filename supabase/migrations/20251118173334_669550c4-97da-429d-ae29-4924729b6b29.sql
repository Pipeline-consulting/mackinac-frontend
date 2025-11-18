-- Drop old policies that check profiles.role
DROP POLICY IF EXISTS "Admins can view all feedback" ON message_feedback;
DROP POLICY IF EXISTS "Users can view their own feedback" ON message_feedback;
DROP POLICY IF EXISTS "Users can update their own feedback" ON message_feedback;

-- Create new admin-only SELECT policy using has_role function
CREATE POLICY "Admins can view all feedback"
  ON message_feedback
  FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Update UPDATE policy - only admins can resolve feedback
CREATE POLICY "Admins can update feedback"
  ON message_feedback
  FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Note: Existing INSERT and DELETE policies remain unchanged
-- "Users can create their own feedback" - allows users to submit feedback
-- "Users can delete their own feedback" - allows users to delete their own feedback