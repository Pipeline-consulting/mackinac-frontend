-- Add unique constraints for external_conversation_id columns
ALTER TABLE public.chat_history 
ADD CONSTRAINT unique_user_external_conversation_chat 
UNIQUE (user_id, external_conversation_id);

ALTER TABLE public.agent_conversations 
ADD CONSTRAINT unique_user_external_conversation_agent 
UNIQUE (user_id, external_conversation_id);