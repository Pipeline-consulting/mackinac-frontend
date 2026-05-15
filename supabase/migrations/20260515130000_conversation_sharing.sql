-- =============================================
-- CONVERSATION SHARING
-- =============================================

ALTER TABLE public.agent_conversations
  ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.agent_conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view shared conversations" ON public.agent_conversations;

-- Allow any authenticated user to view their own or shared conversations
CREATE POLICY "Authenticated users can view shared conversations"
  ON public.agent_conversations FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR is_shared = true);

ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view accessible messages" ON public.agent_messages;
DROP POLICY IF EXISTS "Users can insert messages into own conversations" ON public.agent_messages;

CREATE POLICY "Authenticated users can view accessible messages"
  ON public.agent_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.agent_conversations ac
      WHERE ac.id = agent_messages.conversation_id
      AND (ac.user_id = auth.uid() OR ac.is_shared = true)
    )
  );

-- Allow inserting messages into your own conversations
CREATE POLICY "Users can insert messages into own conversations"
  ON public.agent_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.agent_conversations ac
      WHERE ac.id = agent_messages.conversation_id
      AND ac.user_id = auth.uid()
    )
  );
