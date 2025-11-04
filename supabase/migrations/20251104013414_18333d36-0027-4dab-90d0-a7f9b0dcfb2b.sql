-- Add conversation_url column to agent_conversations
ALTER TABLE agent_conversations ADD COLUMN conversation_url TEXT;

-- Migrate data from chat_history to agent_conversations
-- Update existing conversations with URLs from chat_history
UPDATE agent_conversations ac
SET conversation_url = ch.conversation_url
FROM chat_history ch
WHERE ac.external_conversation_id = ch.external_conversation_id
  AND ac.user_id = ch.user_id
  AND ch.conversation_url IS NOT NULL;

-- Insert conversations that only exist in chat_history
INSERT INTO agent_conversations (
  user_id,
  external_conversation_id,
  title,
  agent_id,
  regulation_id,
  message_count,
  pinned,
  conversation_url,
  created_at,
  updated_at,
  last_message_at
)
SELECT 
  ch.user_id,
  ch.external_conversation_id,
  ch.title,
  ch.agent_id,
  ch.regulation_id,
  ch.message_count,
  ch.pinned,
  ch.conversation_url,
  ch.created_at,
  ch.updated_at,
  ch.updated_at
FROM chat_history ch
WHERE NOT EXISTS (
  SELECT 1 FROM agent_conversations ac
  WHERE ac.external_conversation_id = ch.external_conversation_id
    AND ac.user_id = ch.user_id
);

-- Drop chat_messages table (relationship to chat_history)
DROP TABLE IF EXISTS chat_messages;

-- Drop chat_history table
DROP TABLE IF EXISTS chat_history;