-- Keep two operator logins on Bill Tracker after the @mackinac.org gate.
-- brian@pipeline.app and hassan@boostpanda.ai are not Mackinac Center addresses.
-- The bill_tracker role still does not grant access.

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
      AND (
        lower(regexp_replace(u.email, '^.*@', '')) = 'mackinac.org'
        OR lower(btrim(u.email)) IN (
          'brian@pipeline.app',
          'hassan@boostpanda.ai'
        )
      )
  );
$$;

COMMENT ON FUNCTION public.can_access_bill_tracker(uuid) IS
  'True when the auth email domain is mackinac.org, or the address is an operator allowlist entry.';
