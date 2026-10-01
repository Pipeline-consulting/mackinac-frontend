-- Ask an Expert recipients must be @mackinac.org, plus two operator exceptions.
-- Matches the same addresses already used for Bill Tracker login.

alter table public.bill_experts
  add constraint bill_experts_email_domain_check
  check (
    lower(regexp_replace(email, '^.*@', '')) = 'mackinac.org'
    or lower(btrim(email)) in (
      'hassan@boostpanda.ai',
      'brian@pipeline.app'
    )
  );

alter table public.bill_expert_requests
  add constraint bill_expert_requests_email_domain_check
  check (
    lower(regexp_replace(expert_email, '^.*@', '')) = 'mackinac.org'
    or lower(btrim(expert_email)) in (
      'hassan@boostpanda.ai',
      'brian@pipeline.app'
    )
  );
