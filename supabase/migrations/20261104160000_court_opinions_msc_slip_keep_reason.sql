-- Allow 2016-2021 Michigan Supreme Court slip opinions in court_opinions (PIP-1404).
-- These are published opinions from the court website that had no Michigan
-- Reports page in the 30 Sep 2026 CourtListener drop, so the PIP-912 keep rule
-- left them out. Orders are still not loaded.

alter table public.court_opinions
  drop constraint if exists court_opinions_keep_reason_check;

alter table public.court_opinions
  add constraint court_opinions_keep_reason_check check (keep_reason in (
    'msc-page-under-800',
    'msc-2022-2026',
    'coa-published',
    'msc-2016-2021-slip'
  ));
