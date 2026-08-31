-- Mackinac's editorial stance on each of the 46 MichiganVotes website topics.
--
-- Source: Michael Van Beek's markup of the topic workbook, returned 2026-08-19.
-- Distribution: 17 yes / 21 depends / 2 no_unless / 6 no_always.
--
-- Two consumers, both in scripts/relevance/topic_stance.py:
--   * apply_topic_gate  — no_always is a HARD FILTER. Excluded bills leave the
--     feed entirely; they are not scored low. no_unless excludes only when the
--     bill touches nothing else.
--   * c1_from_stance    — yes → 1.0, depends → 0.5, otherwise 0.25. Replaces the
--     PIP-853 volume heuristic, which returned 1.0 for nearly every bill.
--
-- 'depends' is deliberately inert: it hinges on the bill's impact magnitude,
-- which is PIP-1015, not a topic rule.
--
-- Stances are DATA, not code — editable in the Supabase table editor without a
-- deploy. After changing one, bump ALGO_VERSION and re-run the scorer with
-- --stale-only. Michael's notes are kept verbatim as the audit trail.
--
-- Apply on STAGING first, then promote to prod.

create table if not exists mackinac_topic_stance (
  website_topic text primary key
    references michiganvotes_website_topics(label) on update cascade,
  stance        text not null check (stance in ('yes','no_always','no_unless','depends')),
  notes         text,
  source        text not null default 'michael_markup_2026-08-19',
  marked_by     text,
  marked_at     timestamptz,
  updated_at    timestamptz not null default now()
);

comment on table mackinac_topic_stance is
  'PIP-978 per-topic editorial stance (Michael Van Beek, 2026-08-19). no_always drives a hard exclusion gate, not a low score.';

create index if not exists mackinac_topic_stance_stance_idx
  on mackinac_topic_stance (stance);

create trigger mackinac_topic_stance_set_updated_at
  before update on mackinac_topic_stance
  for each row execute function bill_tracker_set_updated_at();

alter table mackinac_topic_stance enable row level security;

create policy "mackinac_topic_stance is publicly readable"
  on mackinac_topic_stance for select using (true);

insert into mackinac_topic_stance (website_topic, stance, notes, marked_by, marked_at) values
  ('Abortion', 'no_always', 'Outside Mackinac''s stated scope', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Agriculture', 'depends', 'In on regulatory burden; unclear otherwise', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Animals', 'depends', 'Likely out of lane, but licensing angle possible', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Budget', 'yes', 'Core fiscal work', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Business', 'yes', 'Core', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Children', 'depends', 'In on foster/child care licensing; out on family law', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Civil Law', 'depends', 'Tort and liability may be in; family law out', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Civil Rights', 'no_unless', 'The civil right issue impacts the Mackinac Center. For example, free speech rights.', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Commerce', 'yes', 'Core', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Construction', 'yes', 'Licensing and permitting', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Consumer Protection', 'depends', 'In on regulatory cost; out on mandates?', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Corrections', 'depends', 'I''d demote this to "depends" because there have been times when we did not anything on corrections. It depends if we have dedicated resources and expertise, which comes and goes.', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Criminal Law', 'depends', 'High volume - needs a clear rule', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Economic Development', 'yes', 'Corporate subsidies', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Education', 'yes', 'Education is a big subject area, and there are some elements that are social in nature that we don''t get involved in. For example, rules about which books are allowed in the library or most curriculum debates.', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Elections', 'no_unless', 'Unless it impacts the Mackinac Center (working on one right now that does)', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Energy', 'yes', 'Cost and reliability', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Environment', 'depends', 'In on regulatory cost; out on conservation?', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Financial Institutions', 'yes', 'Regulatory burden', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Firearms', 'no_always', 'Outside stated scope', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Food', 'depends', 'In on licensing (food trucks, cottage food)', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Gambling', 'no_always', 'this is between "unless" and "always" - I would lean towards "always."', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Health', 'depends', 'High volume - in on cost, CON, licensing', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Housing', 'yes', 'Supply and zoning', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Human Services', 'depends', 'In on welfare program cost and design?', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Insurance', 'depends', 'There are a lot of insurance laws and regulations that we don''t care about.', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Labor', 'yes', 'Core', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Land Use', 'yes', 'Property rights and zoning', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Law Enforcement', 'depends', 'Split from Corrections - where''s the line?', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Licensing', 'yes', 'Core - occupational licensing', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Liquor', 'depends', 'In on licensing; out on vice framing', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Local Government', 'depends', 'In on transparency and fiscal; structure unclear', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Military', 'no_always', 'State-level defense/veterans out of scope', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Native Americans', 'no_always', 'No bills this session; likely out of lane', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Natural Resources', 'depends', 'In on land use and permitting', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Pensions', 'yes', 'Public pension liability - no bills this session but core', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Public Safety', 'depends', 'Needs a rule', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Public Utilities', 'yes', 'Rate regulation', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Regulations', 'yes', 'Core', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Religion/Church', 'no_always', 'Outside stated scope', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Senior Citizens', 'depends', 'In on pension and healthcare cost', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('State Government', 'yes', 'Highest volume - transparency and FOIA', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Taxes', 'yes', 'Core', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Technology', 'depends', 'In on regulatory burden and privacy mandates?', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Transportation', 'depends', 'In on infrastructure spending and road funding', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z'),
  ('Water', 'depends', 'In on infrastructure cost and utility rates', 'Michael Van Beek', timestamptz '2026-08-19T16:22:25Z')
on conflict (website_topic) do update
  set stance    = excluded.stance,
      notes     = excluded.notes,
      source    = excluded.source,
      marked_by = excluded.marked_by,
      marked_at = excluded.marked_at;
