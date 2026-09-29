-- PIP-1244: Bill Tracker follows the Mackinac Center email, not the bill_tracker role.
-- The role stays in app_role so a specific guest can still be held out later.
-- It no longer grants access. Policies already call this function.

CREATE OR REPLACE FUNCTION public.can_access_bill_tracker(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users AS u
    WHERE u.id = _user_id
      AND lower(regexp_replace(u.email, '^.*@', '')) = 'mackinac.org'
  );
$$;

COMMENT ON FUNCTION public.can_access_bill_tracker(uuid) IS
  'True when the auth email domain is mackinac.org (PIP-1244).';
