-- Add pinned column to chat_history table
ALTER TABLE public.chat_history 
ADD COLUMN pinned BOOLEAN DEFAULT FALSE;

-- Add pinned column to agent_conversations table  
ALTER TABLE public.agent_conversations 
ADD COLUMN pinned BOOLEAN DEFAULT FALSE;