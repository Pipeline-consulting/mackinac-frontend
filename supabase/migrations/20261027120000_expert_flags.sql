-- PIP-1397: flag an expert on a bill for awareness, no response requested.
--
-- Assigning a bill asks the expert for a position. A flag only puts the bill on
-- their radar: no token, no request, nothing owed. A bill can carry several
-- flags, and a flag never touches mcpp_positions (position, priority,
-- department, watch, assigned expert).
--
-- Flags are roster-only (expert_id is required), so the @mackinac.org rule from
-- bill_experts_email_domain_check already covers every recipient. Roster rows
-- are deactivated, never deleted, so a past flag keeps resolving to a name.
--
-- The SPA treats a missing table as "no flags", so this can be applied before
-- or after the frontend ships. Apply before redeploying send-expert-flag.

create table if not exists public.bill_expert_flags (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  expert_id uuid not null references public.bill_experts(id),
  note text,
  flagged_by uuid references auth.users(id) on delete set null,
  flagged_at timestamptz not null default now(),
  email_sent_at timestamptz,
  email_error text,
  created_at timestamptz not null default now()
);

comment on table public.bill_expert_flags is
  'An expert put on a bill''s radar for awareness (PIP-1397). No response is requested. Many per bill, one per expert.';

create unique index if not exists bill_expert_flags_bill_expert_idx
  on public.bill_expert_flags (bill_id, expert_id);

create index if not exists bill_expert_flags_expert_idx
  on public.bill_expert_flags (expert_id, flagged_at desc);

alter table public.bill_expert_flags enable row level security;

-- Insert goes through the send-expert-flag edge function (service role), which
-- also sends the email. Anyone with Bill Tracker access can read and remove.
create policy "bill_expert_flags readable by bill tracker"
  on public.bill_expert_flags for select
  to authenticated
  using (public.can_access_bill_tracker(auth.uid()));

create policy "bill_expert_flags deletable by bill tracker"
  on public.bill_expert_flags for delete
  to authenticated
  using (public.can_access_bill_tracker(auth.uid()));
