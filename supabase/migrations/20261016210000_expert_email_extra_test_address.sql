-- Ask an Expert may also go to one more test address.
--
-- Recipients must be @mackinac.org, plus the operator exceptions already in
-- bill_experts_email_domain_check and bill_expert_requests_email_domain_check.
-- Those checks list the addresses themselves, so a new address is a replaced
-- rule, not a new row. Existing rows still pass the wider list. Nothing is
-- rewritten.
--
-- Apply before the matching SPA and before redeploying send-expert-request.
-- The form and the function keep their own copies of this list.

ALTER TABLE public.bill_experts
  DROP CONSTRAINT IF EXISTS bill_experts_email_domain_check,
  ADD CONSTRAINT bill_experts_email_domain_check
    CHECK (
      lower(regexp_replace(email, '^.*@', '')) = 'mackinac.org'
      OR lower(btrim(email)) IN (
        'hassan@boostpanda.ai',
        'brian@pipeline.app',
        'i.saudshakeel@gmail.com'
      )
    );

ALTER TABLE public.bill_expert_requests
  DROP CONSTRAINT IF EXISTS bill_expert_requests_email_domain_check,
  ADD CONSTRAINT bill_expert_requests_email_domain_check
    CHECK (
      lower(regexp_replace(expert_email, '^.*@', '')) = 'mackinac.org'
      OR lower(btrim(expert_email)) IN (
        'hassan@boostpanda.ai',
        'brian@pipeline.app',
        'i.saudshakeel@gmail.com'
      )
    );
