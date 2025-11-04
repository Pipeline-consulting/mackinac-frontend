-- Add updated_at column to chat_history if it doesn't exist
ALTER TABLE chat_history 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL;

-- Add conversation_url column to store shareable URLs
ALTER TABLE chat_history 
ADD COLUMN IF NOT EXISTS conversation_url TEXT;

-- Add index for faster lookups by URL
CREATE INDEX IF NOT EXISTS idx_chat_history_conversation_url 
ON chat_history(conversation_url);

-- Update existing rows to generate URLs from external_conversation_id
UPDATE chat_history 
SET conversation_url = '/chat?conversation=' || external_conversation_id 
WHERE external_conversation_id IS NOT NULL AND conversation_url IS NULL;