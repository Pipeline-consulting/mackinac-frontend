-- Add resolved column to message_feedback table
ALTER TABLE message_feedback 
ADD COLUMN resolved boolean NOT NULL DEFAULT false;

-- Add index for better performance when filtering by resolved status
CREATE INDEX idx_message_feedback_resolved ON message_feedback(resolved);