-- Sample rows for local development. Stable ids are shared with
-- mackinac-backend/local_fixtures. Runs after migrations on `supabase db reset`.
-- User-owned rows live in seed_dev.sql, which the bootstrap script runs after
-- it creates dev@mackinac.org.

insert into public.bills (
  id, bill_type, bill_number, legislative_cycle, title, description,
  sponsor, status, status_raw, last_action, last_action_at, introduced_date,
  full_text_url, impact_areas, source_id, source_url
) values
(
  '11111111-1111-4111-8111-111111111111',
  'HB', '4001', '2025-2026',
  'Local fixture: sample wetlands notice',
  'A local-only bill used to exercise the feed. Cites MCL 324.101.',
  'Local Sponsor',
  'introduced',
  'Introduced (local fixture)',
  'Introduced and referred to the Committee on Natural Resources',
  '2026-01-15',
  '2026-01-15',
  'http://127.0.0.1/local-fixture/HB-4001',
  array['Environment'],
  '2025-HB-4001',
  'http://127.0.0.1/local-fixture/HB-4001'
),
(
  '22222222-2222-4222-8222-222222222222',
  'SB', '12', '2025-2026',
  'Local fixture: school funding notice',
  'A second local-only bill so the feed is not a single row.',
  'Local Sponsor',
  'in_committee',
  'In committee (local fixture)',
  'Referred to the Committee on Education',
  '2026-02-02',
  '2026-02-01',
  'http://127.0.0.1/local-fixture/SB-12',
  array['Education'],
  '2025-SB-12',
  'http://127.0.0.1/local-fixture/SB-12'
);

insert into public.bill_status_history (
  bill_id, action, action_date, status, sequence, action_hash
) values
(
  '11111111-1111-4111-8111-111111111111',
  'Introduced and referred to the Committee on Natural Resources',
  '2026-01-15',
  'introduced',
  1,
  'local-fixture-hb-4001-introduced'
),
(
  '22222222-2222-4222-8222-222222222222',
  'Referred to the Committee on Education',
  '2026-02-02',
  'in_committee',
  1,
  'local-fixture-sb-12-committee'
);

insert into public.bill_documents (
  id, bill_id, name, document_type, file_url, file_type, html_content, source
) values (
  '33333333-3333-4333-8333-333333333333',
  '11111111-1111-4111-8111-111111111111',
  'Introduced',
  'introduced',
  'http://127.0.0.1/local-fixture/HB-4001.html',
  'text/html',
  '<p>This local fixture bill mentions sample wetlands and MCL 324.101. It is not a real Michigan bill.</p>',
  'scraper'
);

insert into public.bill_relevance_scores (
  bill_id, score, website_topics, components, data_completeness, algo_version, is_excluded
) values (
  '11111111-1111-4111-8111-111111111111',
  72,
  array['Environment'],
  '{"c1": 72}'::jsonb,
  0.80,
  'local-fixture',
  false
);

insert into public.mcpp_positions (
  bill_id, position, priority, department, is_watched
) values (
  '11111111-1111-4111-8111-111111111111',
  'support',
  'high',
  array['energy_environment'],
  false
);

insert into public.fiscal_agency_analyses (
  id, file_url, agency, session, analysis_stage, title, link_text, content, status
) values (
  '44444444-4444-4444-8444-444444444444',
  'http://127.0.0.1/local-fixture/hfa-hb-4001.pdf',
  'HFA',
  '2025-2026',
  'as introduced',
  'Local fixture fiscal analysis for HB 4001',
  'HFA analysis',
  'Local fixture analysis: the sample wetlands notice has no fiscal estimate in this file.',
  'extracted'
);

insert into public.fiscal_agency_analysis_bills (
  analysis_id, legislative_cycle, bill_type, bill_number, source_id, bill_id
) values (
  '44444444-4444-4444-8444-444444444444',
  '2025-2026',
  'HB',
  '4001',
  '2025-HB-4001',
  '11111111-1111-4111-8111-111111111111'
);

insert into public.meeting_question_templates (
  id, meeting_type, questions, is_default
) values (
  '99999999-9999-4999-8999-999999999999',
  'local-dev',
  '["What was discussed?", "What follow-up is needed?"]'::jsonb,
  true
);

select public.refresh_bill_document_search(
  array['11111111-1111-4111-8111-111111111111']::uuid[],
  null
);

-- Tie-barred packages (PIP-1316). HB 6061-6065 list each other, as the real
-- titles do. HB 4034 names HB 4033, which names nobody: a one-way tie-bar
-- still puts both in one package. HB 6063 already has Support, so applying a
-- position to the package has a conflict to show. HB 5016-5021 is a six-bill
-- package, long enough for bill detail to collapse its list (only HB 5016
-- names all five; the others name HB 5016 back).
insert into public.bills (
  id, bill_type, bill_number, legislative_cycle, title, description,
  sponsor, status, status_raw, last_action, last_action_at, introduced_date,
  impact_areas, source_id
)
select
  id::uuid, 'HB', num, '2025-2026',
  subject || ' TIE BAR WITH: ' || tie_bar,
  'Local fixture for the tie-barred package view.',
  'Local Sponsor', 'in_committee', 'In committee (local fixture)',
  'Referred to the Committee on Finance', '2026-03-10', '2026-03-10',
  array['Taxes'], '2025-HB-' || num
from (values
  ('61616161-6061-4061-8061-000000006061', '6061', 'Local fixture: student loan credit for workers who stayed; provide for.', 'HB 6062''26, HB 6063''26, HB 6064''26, HB 6065''26'),
  ('61616161-6062-4062-8062-000000006062', '6062', 'Local fixture: student loan credit for workers who relocated; provide for.', 'HB 6061''26, HB 6063''26, HB 6064''26, HB 6065''26'),
  ('61616161-6063-4063-8063-000000006063', '6063', 'Local fixture: employer student loan credit, graduates; provide for.', 'HB 6061''26, HB 6062''26, HB 6064''26, HB 6065''26'),
  ('61616161-6064-4064-8064-000000006064', '6064', 'Local fixture: employer student loan credit, non-graduates; provide for.', 'HB 6061''26, HB 6062''26, HB 6063''26, HB 6065''26'),
  ('61616161-6065-4065-8065-000000006065', '6065', 'Local fixture: make it in Michigan tax credit program; create.', 'HB 6061''26, HB 6062''26, HB 6063''26, HB 6064''26'),
  ('40344034-4034-4034-8034-000000004034', '4034', 'Local fixture: conforming amendment to the sales tax act; provide for.', 'HB 4033''25'),
  ('50165016-5016-4016-8016-000000005016', '5016', 'Local fixture: school aid budget; make appropriations.', 'HB 5017''25, HB 5018''25, HB 5019''25, HB 5020''25, HB 5021''25'),
  ('50175017-5017-4017-8017-000000005017', '5017', 'Local fixture: school aid budget, transportation; provide for.', 'HB 5016''25'),
  ('50185018-5018-4018-8018-000000005018', '5018', 'Local fixture: school aid budget, special education; provide for.', 'HB 5016''25'),
  ('50195019-5019-4019-8019-000000005019', '5019', 'Local fixture: school aid budget, at-risk pupils; provide for.', 'HB 5016''25'),
  ('50205020-5020-4020-8020-000000005020', '5020', 'Local fixture: school aid budget, literacy coaches; provide for.', 'HB 5016''25'),
  ('50215021-5021-4021-8021-000000005021', '5021', 'Local fixture: school aid budget, school safety; provide for.', 'HB 5016''25')
) as fixture(id, num, subject, tie_bar);

insert into public.bills (
  id, bill_type, bill_number, legislative_cycle, title, description,
  sponsor, status, status_raw, last_action, last_action_at, introduced_date,
  impact_areas, source_id
) values (
  '40334033-4033-4033-8033-000000004033', 'HB', '4033', '2025-2026',
  'Local fixture: sales tax exemption for a local program; provide for.',
  'Local fixture: names no tie-bar itself; HB 4034 names it.',
  'Local Sponsor', 'committee_passed', 'Reported (local fixture)',
  'Reported with recommendation', '2026-03-12', '2026-02-20',
  array['Taxes'], '2025-HB-4033'
);

insert into public.mcpp_positions (bill_id, position, priority, department, is_watched)
values ('61616161-6063-4063-8063-000000006063', 'support', 'medium', array['fiscal'], false);
