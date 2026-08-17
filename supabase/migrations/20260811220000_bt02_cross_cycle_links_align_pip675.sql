-- BT-02 / PIP-675 — Complete proprietary schema alignment
-- Follow-up to 20260808180000_mcpp_positions_bill_notes.sql (partial BT-02).
--
-- This migration:
--   1. Extends mcpp_positions.position CHECK with `unimportant` (keeps `none`)
--   2. Adds mcpp_positions.workflow_status
--   3. Tightens bill_notes.author_id to NOT NULL
--   4. Creates cross_cycle_links
--
-- Apply on STAGING first, then promote to prod.
-- Staff-only RLS remains BT-03 / PIP-695 — temporary authenticated CRUD for now.

-- ---------------------------------------------------------------------------
-- A. Align mcpp_positions.position CHECK (null + six values)
-- ---------------------------------------------------------------------------
do $$
declare
  constraint_name text;
begin
  select c.conname into constraint_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'mcpp_positions'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%position%';

  if constraint_name is not null then
    execute format(
      'alter table public.mcpp_positions drop constraint %I',
      constraint_name
    );
  end if;
end $$;

alter table public.mcpp_positions
  add constraint mcpp_positions_position_check
  check (
    position is null
    or position in (
      'support',
      'oppose',
      'watching',
      'neutral',
      'none',
      'unimportant'
    )
  );

-- ---------------------------------------------------------------------------
-- B. workflow_status (GA internal progress — separate from legislative status)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'mcpp_positions'
      and column_name = 'workflow_status'
  ) then
    alter table public.mcpp_positions
      add column workflow_status text;

    alter table public.mcpp_positions
      add constraint mcpp_positions_workflow_status_check
      check (
        workflow_status is null
        or workflow_status in (
          'assigned',
          'under_review',
          'position_given',
          'priority_given',
          'description_given_for_michiganvotes'
        )
      );
  end if;
end $$;

create index if not exists mcpp_positions_workflow_status_idx
  on public.mcpp_positions (workflow_status);

-- ---------------------------------------------------------------------------
-- C. bill_notes.author_id NOT NULL
-- Drop null-author test/orphan rows before tightening (Phase 1 staff notes).
-- ---------------------------------------------------------------------------
delete from public.bill_notes where author_id is null;

alter table public.bill_notes
  alter column author_id set not null;

-- ---------------------------------------------------------------------------
-- D. cross_cycle_links
-- Phase 1: manual links only (match_type = 'confirmed', confidence null).
-- AI matching is Phase 2 — do not build here.
-- ---------------------------------------------------------------------------
create table if not exists public.cross_cycle_links (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  prior_bill_id uuid not null references public.bills(id) on delete cascade,
  match_type text not null check (match_type in ('confirmed', 'ai_suggested')),
  confidence numeric(5, 2),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (bill_id, prior_bill_id),
  check (bill_id <> prior_bill_id)
);

create index if not exists cross_cycle_links_bill_idx
  on public.cross_cycle_links (bill_id);

create index if not exists cross_cycle_links_prior_bill_idx
  on public.cross_cycle_links (prior_bill_id);

-- ---------------------------------------------------------------------------
-- RLS — temporary permissive policies (BT-03 will tighten)
-- ---------------------------------------------------------------------------
alter table public.cross_cycle_links enable row level security;

-- TODO(BT-03): replace with MCPP-staff-only policies.
create policy "cross_cycle_links readable by authenticated"
  on public.cross_cycle_links for select
  to authenticated
  using (true);

create policy "cross_cycle_links insertable by authenticated"
  on public.cross_cycle_links for insert
  to authenticated
  with check (true);

create policy "cross_cycle_links updatable by authenticated"
  on public.cross_cycle_links for update
  to authenticated
  using (true)
  with check (true);

create policy "cross_cycle_links deletable by authenticated"
  on public.cross_cycle_links for delete
  to authenticated
  using (true);
