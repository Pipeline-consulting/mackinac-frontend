-- Give the backend's service role a 30-second statement limit (PIP-1500).
--
-- Requests through the Supabase API (PostgREST) connect as `authenticator`,
-- which has statement_timeout = 8s, and then switch to the caller's role.
-- `anon` (3s) and `authenticated` (8s) have their own limits. `service_role`
-- has none, so backend requests made with the service key inherit the 8
-- seconds.
--
-- In the production benchmark, filtered vector searches on the two largest
-- collections hit that 8-second limit and returned nothing:
--   * bills, 2025-26 House/Senate bills only: 14 of 15 failed
--   * court opinions, Supreme Court 1990-2020: 7 of 14 failed
-- Results matter more than speed here, so the service role gets 30 seconds.
--
-- How it takes effect: plain Postgres applies ALTER ROLE ... SET only at login,
-- so `psql` as authenticator + `SET ROLE service_role` still shows 8s.
-- PostgREST is different. On every request it applies the impersonated
-- role's settings as transaction-local settings (PostgREST docs,
-- "Impersonated Role Settings"; Supabase docs, "Timeouts"). Checked with
-- PostgREST v12 and this role layout. Before: a service-role request sees
-- 8s, and a 10 s query fails with 57014. After this migration (with no
-- PostgREST restart, thanks to the NOTIFY): it sees 30s and the 10 s query
-- completes. anon still sees 3s, and a 5 s anon query is still cancelled.
--
-- Scope: only requests made with the service-role key, which are the backend
-- and its jobs. The public website key (anon) and signed-in users
-- (authenticated) keep 3s and 8s. lock_timeout is not changed.
--
-- No rows or tables change. To undo:
--   alter role service_role reset statement_timeout;
--   notify pgrst, 'reload config';

alter role service_role set statement_timeout = '30s';

-- PostgREST caches role settings; tell it to read them again.
notify pgrst, 'reload config';
