-- PIP-1565: add new_ui to app_role.
-- Users with this role see a "New UI" switch in the sidebar that turns on
-- the redesigned UI (PIP-1561). Admins grant it in Settings -> Team.
-- Frontend-only gate: no RLS policy reads this role.
-- Must live in its own migration: Postgres cannot use a newly added enum
-- value in the same transaction that adds it.

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'new_ui';
