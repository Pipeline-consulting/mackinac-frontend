-- BT-02 — MCPP proprietary workflow data
-- Tables: mcpp_positions, bill_notes
-- Design: Mackinac-Research-API/Bill-Tracker-feature-plan.md (BT-02)
--
-- Position values follow the Figma Bill Feed (support/oppose/watching/neutral/none).
-- `none` = deliberate "No position"; NULL / missing row = unset "Set position".
--
-- RLS: permissive authenticated read/write for now so the UI can persist.
-- Staff-only RLS (BT-03 / PIP-679) is out of scope for this migration.

-- ---------------------------------------------------------------------------
-- mcpp_positions — one row per bill (MCPP stance + triage metadata)
-- ---------------------------------------------------------------------------
create table if not exists mcpp_positions (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,

  position text check (
    position is null
    or position in ('support', 'oppose', 'watching', 'neutral', 'none')
  ),
  priority text check (
    priority is null
    or priority in ('high', 'medium', 'low')
  ),
  director_assignment text,
  is_published boolean not null default false,

  set_by uuid references auth.users(id),
  set_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (bill_id)
);

create index if not exists mcpp_positions_bill_idx on mcpp_positions (bill_id);
create index if not exists mcpp_positions_position_idx on mcpp_positions (position);
create index if not exists mcpp_positions_priority_idx on mcpp_positions (priority);

create trigger mcpp_positions_set_updated_at
  before update on mcpp_positions
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- bill_notes — append-only staff notes on a bill
-- ---------------------------------------------------------------------------
create table if not exists bill_notes (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,
  content text not null,
  author_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bill_notes_bill_idx
  on bill_notes (bill_id, created_at desc);

create trigger bill_notes_set_updated_at
  before update on bill_notes
  for each row execute function bill_tracker_set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS — temporary permissive policies (BT-03 will tighten)
-- ---------------------------------------------------------------------------
alter table mcpp_positions enable row level security;
alter table bill_notes enable row level security;

-- TODO(BT-03): replace with MCPP-staff-only policies; unpublished positions
-- must never leak to unauthenticated consumers.
create policy "mcpp_positions readable by authenticated"
  on mcpp_positions for select
  to authenticated
  using (true);

create policy "mcpp_positions insertable by authenticated"
  on mcpp_positions for insert
  to authenticated
  with check (true);

create policy "mcpp_positions updatable by authenticated"
  on mcpp_positions for update
  to authenticated
  using (true)
  with check (true);

create policy "mcpp_positions deletable by authenticated"
  on mcpp_positions for delete
  to authenticated
  using (true);

create policy "bill_notes readable by authenticated"
  on bill_notes for select
  to authenticated
  using (true);

create policy "bill_notes insertable by authenticated"
  on bill_notes for insert
  to authenticated
  with check (true);

create policy "bill_notes updatable by authenticated"
  on bill_notes for update
  to authenticated
  using (true)
  with check (true);

create policy "bill_notes deletable by authenticated"
  on bill_notes for delete
  to authenticated
  using (true);
