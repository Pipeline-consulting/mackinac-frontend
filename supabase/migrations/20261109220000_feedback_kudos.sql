-- PIP-394: Kudos on the feedback portal (/ideas). Users can share what went
-- well, next to ideas and bugs, and tag the part of the app it was about.

-- type, screenshot_url, problem_statement and desired_outcome exist in
-- production but were never added by a migration, so a database built from
-- this folder has none of them and cannot save feedback. Add them when
-- missing; on production these are no-ops.
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'idea';
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS screenshot_url text;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS problem_statement text;
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS desired_outcome text;

-- A kudos is a third type.
ALTER TABLE public.ideas DROP CONSTRAINT IF EXISTS ideas_type_check;
ALTER TABLE public.ideas
  ADD CONSTRAINT ideas_type_check CHECK (type IN ('idea', 'bug', 'kudos'));

-- The part of the app a kudos is about (optional). Keep in step with
-- KUDOS_AREAS in src/constants/ideaType.ts.
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS area text;
ALTER TABLE public.ideas DROP CONSTRAINT IF EXISTS ideas_area_check;
ALTER TABLE public.ideas
  ADD CONSTRAINT ideas_area_check CHECK (
    area IS NULL
    OR area IN ('ai_answers', 'search', 'projects', 'bill_tracker', 'agents', 'other')
  );

COMMENT ON COLUMN public.ideas.type IS 'idea, bug, or kudos (PIP-394).';
COMMENT ON COLUMN public.ideas.area IS
  'Part of the app a kudos is about, or null (PIP-394).';

-- A comment notification names what was commented on, not always "idea".
-- It runs as its owner, so its search_path is fixed.
CREATE OR REPLACE FUNCTION public.notify_idea_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  idea_author UUID;
  idea_title TEXT;
  idea_type TEXT;
BEGIN
  SELECT user_id, title, type INTO idea_author, idea_title, idea_type
  FROM public.ideas WHERE id = NEW.idea_id;
  IF idea_author IS NOT NULL AND idea_author <> NEW.user_id THEN
    INSERT INTO public.notifications (user_id, type, title, body, link, metadata)
    VALUES (
      idea_author,
      'idea_comment',
      CASE idea_type
        WHEN 'kudos' THEN 'New comment on your kudos'
        WHEN 'bug' THEN 'New comment on your bug report'
        ELSE 'New comment on your idea'
      END,
      idea_title,
      '/ideas',
      jsonb_build_object('idea_id', NEW.idea_id, 'comment_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$function$;
