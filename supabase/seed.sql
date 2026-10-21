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
