-- Department replaces Director assignment on mcpp_positions (BT-36)
--
-- Michael Van Beek rejected person-level assignment on the Aug 19 2026 sync:
--   * some areas have more than one owner (fiscal policy has two, who split
--     bills between themselves by expertise)
--   * some areas currently have nobody (education, labor)
--   * MCPP staffing churns faster than a roster of named people survives
-- Department-level labelling outlives that churn.
--
-- 'fundamentals' is Michael's intended catch-all and is a NORMAL value: it
-- sorts, filters and displays like the other eight. A bill with no department
-- is the separate empty-array state, not 'fundamentals' and not null.
--
-- text[] with a single-select UI is deliberate. The ticket requires the schema
-- be able to go many-to-many without a migration; a scalar column cannot. The
-- UI writes a one-element array today, and `department=cs.{slug}` already means
-- "has this department" rather than "equals", so multi-select is a UI change.
--
-- Slugs are stored, labels live in DEPARTMENT_OPTIONS (src/data/bills.ts), so
-- relabelling a department is a TS change and not a data migration.
--
-- DROPPED DATA: director_assignment had exactly two non-null rows, both the
-- placeholder 'M. Van Beek' (one of three dummy names in the old hardcoded UI
-- list). No name->department backfill was possible: Michael owns several
-- departments, which is the very reason person-level assignment was rejected.
-- Both rows are recorded here and in the PR that introduced this migration
-- (this file is the audit trail -- the values are inline below, not in a doc):
--   HB 4103  bill_id 3678fd40-96ee-46c3-9e6f-2446d267369f  set 2026-08-13
--   HB 6222  bill_id 0826ce63-a434-40d8-b11e-819c09adb145  set 2026-08-26
-- position / priority / is_watched on those rows are unaffected by this drop.

-- ---------------------------------------------------------------------------
-- A. department column + taxonomy constraint
-- ---------------------------------------------------------------------------
alter table public.mcpp_positions
  add column if not exists department text[] not null default '{}';

-- <@ enforces the taxonomy on every element without a trigger.
-- An empty array is contained by any array, so "no department" stays legal.
alter table public.mcpp_positions
  drop constraint if exists mcpp_positions_department_check;

alter table public.mcpp_positions
  add constraint mcpp_positions_department_check
  check (
    department <@ array[
      'education',
      'energy_environment',
      'labor',
      'transparency',
      'healthcare',
      'fiscal',
      'criminal_justice',
      'regulation',
      'fundamentals'
    ]::text[]
  );

-- GIN supports the `department=cs.{slug}` feed filter.
create index if not exists mcpp_positions_department_idx
  on public.mcpp_positions using gin (department);

-- ---------------------------------------------------------------------------
-- B. Retire director_assignment (see DROPPED DATA above)
-- ---------------------------------------------------------------------------
alter table public.mcpp_positions
  drop column if exists director_assignment;
