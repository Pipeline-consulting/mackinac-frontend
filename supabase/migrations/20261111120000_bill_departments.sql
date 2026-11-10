-- Admins rename, add and remove Bill Tracker departments (PIP-1523).
--
-- Departments were a fixed list of nine slugs in the app, enforced by a CHECK
-- on mcpp_positions.department. They now live in this table. Bills keep
-- storing slugs, and a slug never changes, so renaming a department (its
-- label) leaves every bill's assignment as it was. Removing one archives it
-- (is_active = false): it leaves the pickers and the filter, but bills that
-- already have it keep it. Nothing is deleted.

create table if not exists public.bill_departments (
  slug text primary key
    constraint bill_departments_slug_format check (slug ~ '^[a-z][a-z0-9_]{0,59}$'),
  label text not null
    constraint bill_departments_label_length check (char_length(btrim(label)) between 1 and 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Two departments cannot share a name, in any case, archived ones included,
-- so restoring one never collides with a newer one.
create unique index if not exists bill_departments_label_lower_idx
  on public.bill_departments (lower(btrim(label)));

create trigger bill_departments_set_updated_at
  before update on public.bill_departments
  for each row execute function bill_tracker_set_updated_at();

-- A slug is what bills store; changing it would orphan their assignments.
create or replace function public.bill_departments_keep_slug()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.slug is distinct from old.slug then
    raise exception 'A department''s slug cannot change; rename its label instead'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger bill_departments_keep_slug
  before update on public.bill_departments
  for each row execute function public.bill_departments_keep_slug();

-- The nine departments the app had, with the same labels and order.
insert into public.bill_departments (slug, label, sort_order, created_by) values
  ('education', 'Education', 1, null),
  ('energy_environment', 'Energy/Environment', 2, null),
  ('labor', 'Labor', 3, null),
  ('transparency', 'Transparency', 4, null),
  ('healthcare', 'Healthcare', 5, null),
  ('fiscal', 'Fiscal', 6, null),
  ('criminal_justice', 'Criminal Justice', 7, null),
  ('regulation', 'Regulation', 8, null),
  ('fundamentals', 'Fundamentals', 9, null)
on conflict (slug) do nothing;

alter table public.bill_departments enable row level security;

-- Everyone with the Bill Tracker reads the list; only admins change it.
create policy "bill_departments readable by bill tracker"
  on public.bill_departments for select
  to authenticated
  using ((select public.can_access_bill_tracker((select auth.uid()))));

create policy "bill_departments insertable by admins"
  on public.bill_departments for insert
  to authenticated
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'admin'))
  );

create policy "bill_departments updatable by admins"
  on public.bill_departments for update
  to authenticated
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'admin'))
  )
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'admin'))
  );

-- A bill's departments must exist in the table. One newly added to a bill
-- must also be active; one it already had may be archived, so editing a
-- bill's other fields never fails on a department that was removed later.
-- The app saves with an upsert, whose BEFORE INSERT trigger fires on the
-- proposed row even when the bill already has one, so an insert compares
-- against the existing row too.
create or replace function public.mcpp_positions_check_departments()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  unknown text;
  archived text;
  had text[];
begin
  if new.department is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    had := old.department;
  else
    select p.department into had from public.mcpp_positions p where p.bill_id = new.bill_id;
  end if;
  if new.department is not distinct from had then
    return new;
  end if;

  select d into unknown
  from unnest(new.department) as d
  where not exists (select 1 from public.bill_departments b where b.slug = d)
  limit 1;
  if unknown is not null then
    raise exception 'Unknown department: %', unknown using errcode = '23514';
  end if;

  select d into archived
  from unnest(new.department) as d
  join public.bill_departments b on b.slug = d and not b.is_active
  where not (d = any (coalesce(had, '{}')))
  limit 1;
  if archived is not null then
    raise exception 'Department % has been removed', archived using errcode = '23514';
  end if;

  return new;
end;
$$;

alter table public.mcpp_positions drop constraint if exists mcpp_positions_department_check;

create trigger mcpp_positions_check_departments
  before insert or update of department on public.mcpp_positions
  for each row execute function public.mcpp_positions_check_departments();
