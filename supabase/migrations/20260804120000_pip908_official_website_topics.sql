-- PIP-908 follow-up — expand michiganvotes_website_topics to official visible set (46)
-- Adds 5 labels present in MichiganVotes_Topics_2026-08-04.sql but missing from
-- the initial 41-topic seed: Corrections, Insurance, Law Enforcement,
-- Native Americans, Pensions.
-- Apply on STAGING first, then promote to prod.

insert into michiganvotes_website_topics (slug, label, sort_order) values
  ('corrections', 'Corrections', 42),
  ('insurance', 'Insurance', 43),
  ('law_enforcement', 'Law Enforcement', 44),
  ('native_americans', 'Native Americans', 45),
  ('pensions', 'Pensions', 46)
on conflict (slug) do update
  set label = excluded.label,
      sort_order = excluded.sort_order;

-- Reorder full visible set to match official A–Z topic names for readability.
update michiganvotes_website_topics set sort_order = v.sort_order
from (values
  ('abortion', 1),
  ('agriculture', 2),
  ('animals', 3),
  ('budget', 4),
  ('business', 5),
  ('children', 6),
  ('civil_law', 7),
  ('civil_rights', 8),
  ('commerce', 9),
  ('construction', 10),
  ('consumer_protection', 11),
  ('corrections', 12),
  ('criminal_law', 13),
  ('economic_development', 14),
  ('education', 15),
  ('elections', 16),
  ('energy', 17),
  ('environment', 18),
  ('financial_institutions', 19),
  ('firearms', 20),
  ('food', 21),
  ('gambling', 22),
  ('health', 23),
  ('housing', 24),
  ('human_services', 25),
  ('insurance', 26),
  ('labor', 27),
  ('land_use', 28),
  ('law_enforcement', 29),
  ('licensing', 30),
  ('liquor', 31),
  ('local_government', 32),
  ('military', 33),
  ('native_americans', 34),
  ('natural_resources', 35),
  ('pensions', 36),
  ('public_safety', 37),
  ('public_utilities', 38),
  ('regulations', 39),
  ('religion_church', 40),
  ('senior_citizens', 41),
  ('state_government', 42),
  ('taxes', 43),
  ('technology', 44),
  ('transportation', 45),
  ('water', 46)
) as v(slug, sort_order)
where michiganvotes_website_topics.slug = v.slug;
