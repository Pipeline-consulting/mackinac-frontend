-- PIP-1074 / BT-37 — Ask an expert
--
-- App-managed roster + per-bill request (token + recommendation).
-- The expert's answer is a recommendation displayed next to the AI suggestion;
-- it never writes mcpp_positions.position. Official stance stays on the
-- existing Position / Priority controls.
--
-- Deactivate, do not delete: historical requests keep resolving to a name.
-- Assignment (expert_id) is independent of department.

-- ---------------------------------------------------------------------------
-- A. bill_experts — managed roster
-- ---------------------------------------------------------------------------
create table if not exists public.bill_experts (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text not null,
  focus_area text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bill_experts_email_format_check
    check (email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
);

create unique index if not exists bill_experts_email_lower_idx
  on public.bill_experts (lower(email));

create index if not exists bill_experts_active_idx
  on public.bill_experts (is_active, last_name, first_name);

create trigger bill_experts_set_updated_at
  before update on public.bill_experts
  for each row execute function bill_tracker_set_updated_at();

alter table public.bill_experts enable row level security;

create policy "bill_experts readable by authenticated"
  on public.bill_experts for select
  to authenticated
  using (true);

create policy "bill_experts insertable by authenticated"
  on public.bill_experts for insert
  to authenticated
  with check (true);

create policy "bill_experts updatable by authenticated"
  on public.bill_experts for update
  to authenticated
  using (true)
  with check (true);

-- No delete policy: deactivate instead so past assignments keep a name.

insert into public.bill_experts (first_name, last_name, email, focus_area)
select seed.first_name, seed.last_name, seed.email, seed.focus_area
from (
  values
    ('Michael', 'Van Beek', 'vanbeek@mackinac.org', 'Education'),
    ('Michael', 'LaFaive', 'lafaive@mackinac.org', 'Fiscal'),
    ('James', 'Hohman', 'hohman@mackinac.org', 'Fiscal'),
    ('Adam', 'Stacey', 'stacey@mackinac.org', 'Energy/Environment'),
    ('Jarrett', 'Skorup', 'skorup@mackinac.org', 'Transparency'),
    ('David', 'Stevenson', 'stevenson@mackinac.org', 'Energy/Environment'),
    ('Steve', 'Delie', 'delie@mackinac.org', 'Labor')
) as seed(first_name, last_name, email, focus_area)
where not exists (
  select 1
  from public.bill_experts existing
  where lower(existing.email) = lower(seed.email)
);

-- ---------------------------------------------------------------------------
-- B. mcpp_positions.expert_id — current single assignment (feed filter)
-- ---------------------------------------------------------------------------
alter table public.mcpp_positions
  add column if not exists expert_id uuid references public.bill_experts(id);

create index if not exists mcpp_positions_expert_id_idx
  on public.mcpp_positions (expert_id)
  where expert_id is not null;

-- ---------------------------------------------------------------------------
-- C. bill_expert_requests — one row per ask (token + response)
-- ---------------------------------------------------------------------------
create table if not exists public.bill_expert_requests (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  expert_id uuid references public.bill_experts(id),
  expert_name text not null,
  expert_email text not null,
  note text,
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  token_hash text not null,
  token_expires_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'responded', 'cancelled', 'expired')),
  response_position text
    check (
      response_position is null
      or response_position in ('support', 'oppose', 'neutral', 'no_position')
    ),
  response_priority text
    check (
      response_priority is null
      or response_priority in ('high', 'medium', 'low')
    ),
  response_reasoning text,
  responded_at timestamptz,
  email_sent_at timestamptz,
  email_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists bill_expert_requests_token_hash_idx
  on public.bill_expert_requests (token_hash);

create unique index if not exists bill_expert_requests_one_pending_per_bill_idx
  on public.bill_expert_requests (bill_id)
  where status = 'pending';

create index if not exists bill_expert_requests_bill_idx
  on public.bill_expert_requests (bill_id, requested_at desc);

create trigger bill_expert_requests_set_updated_at
  before update on public.bill_expert_requests
  for each row execute function bill_tracker_set_updated_at();

alter table public.bill_expert_requests enable row level security;

create policy "bill_expert_requests readable by authenticated"
  on public.bill_expert_requests for select
  to authenticated
  using (true);

create policy "bill_expert_requests insertable by authenticated"
  on public.bill_expert_requests for insert
  to authenticated
  with check (true);

create policy "bill_expert_requests updatable by authenticated"
  on public.bill_expert_requests for update
  to authenticated
  using (true)
  with check (true);

-- Anonymous access is only through edge functions (service role).
