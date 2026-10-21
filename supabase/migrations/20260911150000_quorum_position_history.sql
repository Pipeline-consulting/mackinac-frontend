-- Quorum position history. The hosted project already has this version recorded.
-- Idempotent so a fresh local replay creates the table.
-- can_access_bill_tracker() does not exist yet at this point in the chain
-- (it arrives in 20260921160001), so local read access is any signed-in user.

CREATE TABLE IF NOT EXISTS public.quorum_position_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quorum_id integer NOT NULL,
  source_key text NOT NULL,
  label_tier text NOT NULL,
  bill_id uuid REFERENCES public.bills (id) ON DELETE SET NULL,
  bill_number text,
  session text,
  status text,
  introduced_date date,
  label text,
  stance_raw text,
  priority_raw text,
  notes text,
  package_id text,
  source_link text,
  issue_areas text[] NOT NULL DEFAULT '{}',
  issues text[] NOT NULL DEFAULT '{}',
  source_files text[] NOT NULL DEFAULT '{}',
  ingested_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS quorum_position_history_source_key_idx
  ON public.quorum_position_history (source_key);

ALTER TABLE public.quorum_position_history ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'quorum_position_history'
      AND policyname = 'quorum history readable by authenticated'
  ) THEN
    EXECUTE $p$
      CREATE POLICY "quorum history readable by authenticated"
        ON public.quorum_position_history FOR SELECT
        TO authenticated
        USING (true)
    $p$;
  END IF;
END $$;

GRANT SELECT ON public.quorum_position_history TO authenticated, service_role;
GRANT ALL ON public.quorum_position_history TO service_role;
