-- PIP-883 / BT-35: flag history rows where a chamber reached the floor
-- without a standing-committee report.
--
-- The scraper sets this on the existing legislature line (an approved
-- discharge, or the floor action itself). It does not insert a synthetic
-- history row. Existing rows stay false until
-- scrapers/backfill_skipped_committee.py --commit runs.
--
-- No RLS change. bill_status_history is already publicly readable, and
-- writes stay on the service role.

ALTER TABLE public.bill_status_history
  ADD COLUMN IF NOT EXISTS skipped_committee boolean NOT NULL DEFAULT false;
