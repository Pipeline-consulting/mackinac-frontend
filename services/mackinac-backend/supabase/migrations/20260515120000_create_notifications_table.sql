CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('idea_comment', 'task_completed', 'project_shared')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users see own notifications" ON public.notifications
  FOR ALL USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION notify_idea_comment()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  idea_author UUID;
  idea_title TEXT;
BEGIN
  SELECT user_id, title INTO idea_author, idea_title FROM public.ideas WHERE id = NEW.idea_id;
  IF idea_author IS NOT NULL AND idea_author <> NEW.user_id THEN
    INSERT INTO public.notifications (user_id, type, title, body, link, metadata)
    VALUES (
      idea_author,
      'idea_comment',
      'New comment on your idea',
      idea_title,
      '/ideas',
      jsonb_build_object('idea_id', NEW.idea_id, 'comment_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_idea_comment
  AFTER INSERT ON public.idea_comments
  FOR EACH ROW EXECUTE FUNCTION notify_idea_comment();

CREATE OR REPLACE FUNCTION notify_task_completed()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  task_name TEXT;
  project_name TEXT;
  owner_id UUID;
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    SELECT t.name, t.user_id, p.title
      INTO task_name, owner_id, project_name
      FROM public.tasks t
      JOIN public.projects p ON p.id = t.project_id
      WHERE t.id = NEW.task_id;
    IF owner_id IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, type, title, body, link, metadata)
      VALUES (
        owner_id,
        'task_completed',
        'Task completed',
        task_name || ' in ' || project_name,
        '/projects/' || NEW.project_id,
        jsonb_build_object('task_id', NEW.task_id, 'project_id', NEW.project_id)
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_task_completed
  AFTER UPDATE ON public.task_runs
  FOR EACH ROW EXECUTE FUNCTION notify_task_completed();
