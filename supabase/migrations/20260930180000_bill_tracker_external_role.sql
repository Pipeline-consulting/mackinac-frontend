-- @mackinac.org keeps Bill Tracker automatically.
-- Any other login needs the bill_tracker role, which Settings can grant or revoke.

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
  )
  OR public.has_role(_user_id, 'bill_tracker');
$$;

COMMENT ON FUNCTION public.can_access_bill_tracker(uuid) IS
  'True for a mackinac.org auth email, or when the user has the bill_tracker role.';
