-- Archive a project out of your own Projects list (PIP-1636).
--
-- Michael Van Beek's list was getting long. Archiving is per person: it hides
-- the project for the person who archived it, not for the owner or the other
-- members, and a member can archive a shared project they cannot edit. So it
-- is a row per person here, not a column on projects: a column would hide the
-- project for every member, only the owner could set it (projects' update
-- policy), and setting it would bump projects.updated_at, which orders the list.
--
-- Restoring deletes the row. A row goes with its project or its user. It stays
-- when a member is removed from a shared project: they cannot see it then, and
-- if they are added back it is still their own choice, in their Archived tab
-- with Restore, so it is not reset behind their back.

create table if not exists public.project_archives (
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  archived_at timestamptz not null default now(),
  primary key (user_id, project_id)
);

-- Deleting a project looks its rows up by project.
create index if not exists project_archives_project_idx on public.project_archives (project_id);

alter table public.project_archives enable row level security;

-- Stated explicitly; RLS below decides which rows. No update: restore deletes.
-- The project's default privileges grant more (update, truncate), so those
-- are taken back, and anon gets nothing.
revoke all on public.project_archives from anon, authenticated;
grant select, insert, delete on public.project_archives to authenticated;

create policy "project_archives readable by their user"
  on public.project_archives for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Only your own row, and only for a project you can see (yours or shared with you).
create policy "project_archives insertable for a visible project"
  on public.project_archives for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.projects p
      where p.id = project_id
        and (p.user_id = (select auth.uid()) or public.is_project_member((select auth.uid()), p.id))
    )
  );

create policy "project_archives deletable by their user"
  on public.project_archives for delete
  to authenticated
  using ((select auth.uid()) = user_id);

comment on table public.project_archives is
  'Projects a person archived out of their own Projects list (PIP-1636). One row per person and project; restoring deletes it.';
