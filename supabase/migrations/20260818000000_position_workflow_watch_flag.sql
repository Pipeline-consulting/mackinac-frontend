-- Align MCPP stance values, add Watch flag, unset visibility
--
-- 1. is_watched is an independent tracking flag (not a position).
-- 2. Shared position enum: support / oppose / neutral / no_position (or null).
--    Legacy watching → watch flag + unset stance.
--    Legacy none / unimportant → no_position.
-- 3. AI suggestions use the same four values (watching / no_position_found
--    collapse to no_position).
-- 4. is_published is nullable so Visibility can be unset (Select visibility).

-- ---------------------------------------------------------------------------
-- A. Watch flag
-- ---------------------------------------------------------------------------
alter table public.mcpp_positions
  add column if not exists is_watched boolean not null default false;

create index if not exists mcpp_positions_watched_idx
  on public.mcpp_positions (bill_id)
  where is_watched;

-- ---------------------------------------------------------------------------
-- B. Drop old mcpp_positions.position CHECK so we can rewrite values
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
    and pg_get_constraintdef(c.oid) ilike '%position%'
    and c.conname <> 'mcpp_positions_workflow_status_check';

  if constraint_name is not null then
    execute format(
      'alter table public.mcpp_positions drop constraint %I',
      constraint_name
    );
  end if;
end $$;

-- watching becomes the flag, not a stance
update public.mcpp_positions
set is_watched = true, position = null
where position = 'watching';

update public.mcpp_positions
set position = 'no_position'
where position in ('none', 'unimportant');

alter table public.mcpp_positions
  add constraint mcpp_positions_position_check
  check (
    position is null
    or position in ('support', 'oppose', 'neutral', 'no_position')
  );

-- ---------------------------------------------------------------------------
-- C. ai_position_suggestions — same four-value set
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
    and t.relname = 'ai_position_suggestions'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%position%';

  if constraint_name is not null then
    execute format(
      'alter table public.ai_position_suggestions drop constraint %I',
      constraint_name
    );
  end if;
end $$;

update public.ai_position_suggestions
set position = 'no_position'
where position in ('watching', 'no_position_found');

alter table public.ai_position_suggestions
  add constraint ai_position_suggestions_position_check
  check (position in ('support', 'oppose', 'neutral', 'no_position'));

-- ---------------------------------------------------------------------------
-- D. Visibility unset — is_published nullable, default dropped
-- ---------------------------------------------------------------------------
alter table public.mcpp_positions
  alter column is_published drop not null;

alter table public.mcpp_positions
  alter column is_published drop default;

-- Existing false rows were the old implicit default, not a conscious Private.
update public.mcpp_positions
set is_published = null
where is_published is false;
