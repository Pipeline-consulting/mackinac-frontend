-- Users follow Bill Tracker departments to see those bills in My Bills
-- (PIP-1525). One row per user and department they follow. Following is
-- awareness only: nothing here sends a request or an email.
--
-- A department is never deleted (PIP-1523 archives it), so the reference
-- holds; a follow of an archived department stays until the user removes it.

create table if not exists public.bill_department_follows (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  department text not null references public.bill_departments(slug),
  created_at timestamptz not null default now(),
  primary key (user_id, department)
);

alter table public.bill_department_follows enable row level security;

-- Explicit, not left to default privileges; the policies below still decide
-- which rows. No update: a follow is added or removed, never changed.
grant select, insert, delete on public.bill_department_follows to authenticated;

-- Each Bill Tracker user reads, adds and removes only their own follows.
create policy "bill_department_follows readable by owner"
  on public.bill_department_follows for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.can_access_bill_tracker((select auth.uid())))
  );

-- A new follow must be of an active department, as a newly assigned bill
-- department must be (PIP-1523); one archived later stays followed.
create policy "bill_department_follows insertable by owner"
  on public.bill_department_follows for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.can_access_bill_tracker((select auth.uid())))
    and exists (
      select 1 from public.bill_departments d
      where d.slug = department and d.is_active
    )
  );

create policy "bill_department_follows deletable by owner"
  on public.bill_department_follows for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.can_access_bill_tracker((select auth.uid())))
  );
