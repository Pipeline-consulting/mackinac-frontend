-- PIP-1511: Bill Tracker follows the bill_tracker role for every login.
-- Copy today's @mackinac.org access onto that role first, so nobody who
-- can open the feed today loses it when the email shortcut is removed.
-- A later signup does not get the role. An admin grants it from Settings.

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'bill_tracker'::public.app_role
FROM auth.users AS u
WHERE lower(regexp_replace(u.email, '^.*@', '')) = 'mackinac.org'
ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.can_access_bill_tracker(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'bill_tracker');
$$;

COMMENT ON FUNCTION public.can_access_bill_tracker(uuid) IS
  'True when the user has the bill_tracker role (PIP-1511).';
