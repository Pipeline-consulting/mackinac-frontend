-- PIP-1311: a bill note's author can edit and delete it; nobody else can.
--
-- Pinning stays team-wide (any bill tracker user can pin any note, PIP-686),
-- so the UPDATE policy keeps its bill-tracker scope and a trigger guards the
-- text instead: only the author may change `content`, and doing so stamps
-- `edited_at`. `updated_at` cannot mark an edit because pinning bumps it too.
--
-- DELETE becomes author-only, and INSERT must carry the caller's own
-- author_id, so a note can no longer be posted under someone else's name now
-- that the author is shown on every note.
--
-- The service role (auth.uid() is null) is not blocked, so backend jobs can
-- still repair notes (e.g. move them to a merged bill).

-- ---------------------------------------------------------------------------
-- edited_at
-- ---------------------------------------------------------------------------
ALTER TABLE public.bill_notes
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

COMMENT ON COLUMN public.bill_notes.edited_at IS
  'When the author last changed the note text (PIP-1311). Null = never edited. Pinning does not set it.';

-- ---------------------------------------------------------------------------
-- UPDATE guard: author-only text changes, fixed ownership
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bill_notes_guard_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND (
       NEW.id IS DISTINCT FROM OLD.id
       OR NEW.author_id IS DISTINCT FROM OLD.author_id
       OR NEW.bill_id IS DISTINCT FROM OLD.bill_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
     ) THEN
    RAISE EXCEPTION 'A note''s id, author, bill and creation time cannot change'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.content IS DISTINCT FROM OLD.content THEN
    IF auth.uid() IS NOT NULL AND auth.uid() <> OLD.author_id THEN
      RAISE EXCEPTION 'Only the author can edit this note'
        USING ERRCODE = '42501';
    END IF;
    NEW.edited_at := now();
  ELSE
    -- Pinning and other non-text updates never mark the note as edited.
    NEW.edited_at := OLD.edited_at;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.bill_notes_guard_update() IS
  'PIP-1311: only the author changes note text (stamps edited_at); id, author, bill and created_at are fixed.';

DROP TRIGGER IF EXISTS bill_notes_guard_update ON public.bill_notes;
CREATE TRIGGER bill_notes_guard_update
  BEFORE UPDATE ON public.bill_notes
  FOR EACH ROW EXECUTE FUNCTION public.bill_notes_guard_update();

-- ---------------------------------------------------------------------------
-- INSERT / DELETE policies (replace the PIP-1126 bill-tracker-wide ones)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "bill_notes insertable by bill tracker" ON public.bill_notes;
DROP POLICY IF EXISTS "bill_notes insertable by their author" ON public.bill_notes;
CREATE POLICY "bill_notes insertable by their author"
  ON public.bill_notes FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_access_bill_tracker(auth.uid())
    AND author_id = auth.uid()
  );

DROP POLICY IF EXISTS "bill_notes deletable by bill tracker" ON public.bill_notes;
DROP POLICY IF EXISTS "bill_notes deletable by their author" ON public.bill_notes;
CREATE POLICY "bill_notes deletable by their author"
  ON public.bill_notes FOR DELETE
  TO authenticated
  USING (
    public.can_access_bill_tracker(auth.uid())
    AND author_id = auth.uid()
  );
