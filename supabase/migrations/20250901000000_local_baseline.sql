-- Objects the hosted project had before migrations were checked in.
-- Each statement leaves an existing object alone. chat_history and chat_messages
-- were dropped later in this chain, so they are created only when this file is
-- running on an empty database (agent_conversations has no conversation_url yet).
-- Shapes match the schema before 20250922175315. Later migrations add columns.

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  name text,
  email text,
  role text DEFAULT 'user'::text,
  avatar_url text
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'update_updated_at_column'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION public.update_updated_at_column()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      BEGIN
        NEW.updated_at = timezone('utc'::text, now());
        RETURN NEW;
      END;
      $body$
    $fn$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'handle_new_user'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION public.handle_new_user()
      RETURNS trigger
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      BEGIN
        INSERT INTO public.profiles (id, name, email, role)
        VALUES (
          NEW.id,
          COALESCE(NEW.raw_user_meta_data->>'name', NEW.email),
          NEW.email,
          'user'
        );
        RETURN NEW;
      END;
      $body$
    $fn$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'on_auth_user_created'
      AND tgrelid = 'auth.users'::regclass
  ) THEN
    EXECUTE $trg$
      CREATE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()
    $trg$;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'Public profiles are viewable by everyone'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Public profiles are viewable by everyone"
        ON public.profiles FOR SELECT
        USING (true)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'Authenticated users can view all profiles'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Authenticated users can view all profiles"
        ON public.profiles FOR SELECT
        TO authenticated
        USING (true)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'Users can view all profiles'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can view all profiles"
        ON public.profiles FOR SELECT
        USING (true)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'Users can insert own profile'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can insert own profile"
        ON public.profiles FOR INSERT
        WITH CHECK (auth.uid() = id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'Users can insert their own profile'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can insert their own profile"
        ON public.profiles FOR INSERT
        WITH CHECK (auth.uid() = id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'Users can delete own profile'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can delete own profile"
        ON public.profiles FOR DELETE
        USING (auth.uid() = id)
    $p$;
  END IF;
END $$;

-- Early chat tables. pinned, external_conversation_id, conversation_url, and
-- is_shared are added by later migrations. No foreign keys to dashboard-only
-- tables (user_agents, regulations).

CREATE TABLE IF NOT EXISTS public.agent_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  user_id uuid NOT NULL,
  agent_id uuid,
  regulation_id uuid,
  title text NOT NULL,
  last_message_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  message_count integer
);

CREATE TABLE IF NOT EXISTS public.agent_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  conversation_id uuid NOT NULL REFERENCES public.agent_conversations (id) ON DELETE CASCADE,
  content text NOT NULL,
  sender text NOT NULL,
  metadata jsonb
);

DO $$
BEGIN
  IF to_regclass('public.chat_history') IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'agent_conversations'
         AND column_name = 'conversation_url'
     ) THEN
    CREATE TABLE public.chat_history (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL,
      title text,
      agent_id uuid,
      regulation_id uuid,
      message_count integer,
      created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
    );
    CREATE TABLE public.chat_messages (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      chat_history_id uuid,
      content text,
      created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
    );
  END IF;
END $$;

-- Used by the projects screen. No migration creates it.
CREATE TABLE IF NOT EXISTS public.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid NOT NULL,
  name text NOT NULL,
  storage_path text NOT NULL,
  public_url text,
  source_url text,
  mime_type text NOT NULL DEFAULT 'application/octet-stream',
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'files'
      AND policyname = 'Users can view their own files'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can view their own files"
        ON public.files FOR SELECT
        USING (auth.uid() = user_id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'files'
      AND policyname = 'Users can insert their own files'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can insert their own files"
        ON public.files FOR INSERT
        WITH CHECK (auth.uid() = user_id)
    $p$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'files'
      AND policyname = 'Users can delete their own files'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Users can delete their own files"
        ON public.files FOR DELETE
        USING (auth.uid() = user_id)
    $p$;
  END IF;
END $$;

-- Supabase agents row used by document generation. Mongo has a separate agents
-- collection. This table already exists on the hosted project.
CREATE TABLE IF NOT EXISTS public.agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'active',
  system_prompt text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'agents'
      AND policyname = 'Authenticated users can view agents'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "Authenticated users can view agents"
        ON public.agents FOR SELECT
        TO authenticated
        USING (true)
    $p$;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_conversations TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_messages TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.files TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agents TO anon, authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.chat_history') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_history TO anon, authenticated, service_role';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO anon, authenticated, service_role';
  END IF;
END $$;
