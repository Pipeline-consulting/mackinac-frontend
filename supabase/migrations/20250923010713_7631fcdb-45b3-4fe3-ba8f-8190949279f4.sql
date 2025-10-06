-- Add external_conversation_id column to chat_history table
ALTER TABLE public.chat_history 
ADD COLUMN external_conversation_id TEXT;

-- Add external_conversation_id column to agent_conversations table  
ALTER TABLE public.agent_conversations
ADD COLUMN external_conversation_id TEXT;

-- Create indexes for performance
CREATE INDEX idx_chat_history_external_conversation_id ON public.chat_history(user_id, external_conversation_id);
CREATE INDEX idx_agent_conversations_external_conversation_id ON public.agent_conversations(user_id, external_conversation_id);