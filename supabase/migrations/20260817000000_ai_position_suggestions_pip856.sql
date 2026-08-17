-- BT-31 / BT-32 — AI position suggestions (PIP-855 schema, PIP-856 T4 writer)
-- The AI never writes to mcpp_positions; suggestions live here until a
-- Government Affairs staffer accepts or overrides them.
--
-- Position values: BT-02 four-value set (support/oppose/watching) plus
-- no_position_found. There is no `neutral` — abstain is first-class.
--
-- RLS: permissive authenticated read for now, consistent with mcpp_positions.
-- Staff-only RLS (BT-03 / PIP-679) will tighten both tables together.

create table if not exists ai_position_suggestions (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,

  position text not null check (
    position in ('support', 'oppose', 'watching', 'no_position_found')
  ),
  basis_tier smallint not null check (basis_tier between 1 and 5),
  confidence numeric(3, 2) check (
    confidence is null
    or (confidence >= 0 and confidence <= 1)
  ),
  basis_summary text,
  rationale text,
  citations jsonb not null default '[]'::jsonb,
  related_bill_ids uuid[] not null default '{}',
  requires_human_review boolean not null default true,

  model_version text,
  corpus_snapshot text,
  created_at timestamptz not null default now(),
  superseded_by uuid references ai_position_suggestions(id)
);

create index if not exists ai_position_suggestions_bill_idx
  on ai_position_suggestions (bill_id, created_at desc);

-- Fast lookup of the current (non-superseded) suggestion per bill.
create index if not exists ai_position_suggestions_active_idx
  on ai_position_suggestions (bill_id)
  where superseded_by is null;

-- ---------------------------------------------------------------------------
-- RLS — internal data; suggestions must not leak publicly (BT-03 will tighten)
-- ---------------------------------------------------------------------------
alter table ai_position_suggestions enable row level security;

create policy "ai_position_suggestions readable by authenticated"
  on ai_position_suggestions for select
  to authenticated
  using (true);

-- Writes happen from the backend via the service role (bypasses RLS).
-- No insert/update policies for authenticated: the AI pipeline is the only
-- writer, and accept/override flows write to mcpp_positions instead (BT-08).
