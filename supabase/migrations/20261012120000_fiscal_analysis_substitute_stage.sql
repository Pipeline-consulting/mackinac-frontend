-- A "Summary of Substitute Bill in Committee" is a committee rewrite, not the
-- introduced bill. The scraper used to match "in committee" first and stored
-- these analyses as 'as introduced'; it now checks "substitute" first (backend
-- classify_stage). Re-label the rows already stored that way.
--
-- Safe to re-run: once a row is 'as reported' it no longer matches.
UPDATE public.fiscal_agency_analyses
SET analysis_stage = 'as reported'
WHERE analysis_stage = 'as introduced'
  AND link_text ILIKE '%substitute%';
