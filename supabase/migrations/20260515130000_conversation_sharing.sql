-- Conversation sharing. The hosted project already has this version recorded.
-- Idempotent so a fresh local replay gains the column and policies.

ALTER TABLE public.agent_conversations
  ADD COLUMN IF NOT EXISTS is_shared boolean NOT NULL DEFAULT false;

ALTER TABLE public.agent_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agent_conversations'
      AND policyname = 'Users can view their own or shared conversations'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can view their own or shared conversations"
        ON public.agent_conversations FOR SELECT
        USING (auth.uid() = user_id OR is_shared = true)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agent_conversations'
      AND policyname = 'Users can insert their own conversations'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can insert their own conversations"
        ON public.agent_conversations FOR INSERT
        WITH CHECK (auth.uid() = user_id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agent_conversations'
      AND policyname = 'Users can update their own conversations'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can update their own conversations"
        ON public.agent_conversations FOR UPDATE
        USING (auth.uid() = user_id)
        WITH CHECK (auth.uid() = user_id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agent_conversations'
      AND policyname = 'Users can delete their own conversations'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can delete their own conversations"
        ON public.agent_conversations FOR DELETE
        USING (auth.uid() = user_id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agent_messages'
      AND policyname = 'Users can view messages of their own or shared conversations'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can view messages of their own or shared conversations"
        ON public.agent_messages FOR SELECT
        USING (
          EXISTS (
            SELECT 1 FROM public.agent_conversations c
            WHERE c.id = agent_messages.conversation_id
              AND (c.user_id = auth.uid() OR c.is_shared = true)
          )
        )
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agent_messages'
      AND policyname = 'Users can insert messages into their own conversations'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can insert messages into their own conversations"
        ON public.agent_messages FOR INSERT
        WITH CHECK (
          EXISTS (
            SELECT 1 FROM public.agent_conversations c
            WHERE c.id = agent_messages.conversation_id
              AND c.user_id = auth.uid()
          )
        )
    $p$;
  END IF;
END $$;
