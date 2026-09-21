-- PIP-1126: add bill_tracker to app_role.
-- Must live in its own migration: Postgres cannot use a newly added enum
-- value in the same transaction that adds it.

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'bill_tracker';
