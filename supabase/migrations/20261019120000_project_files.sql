-- project_files and the project-files bucket were created in the dashboard.
-- The projects screen selects this table on every load. Create it when missing
-- so a local replay can open a project. Existing hosted objects are left as they are.

create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null,
  name text not null,
  type text not null,
  size bigint not null,
  storage_path text not null,
  ai_text text,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

alter table public.project_files enable row level security;

grant select, insert, update, delete on public.project_files to authenticated;
grant all on public.project_files to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_files'
      and policyname = 'Users can view their own project files'
  ) then
    execute $policy$
      create policy "Users can view their own project files"
      on public.project_files for select
      using (auth.uid() = user_id)
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_files'
      and policyname = 'Users can insert their own project files'
  ) then
    execute $policy$
      create policy "Users can insert their own project files"
      on public.project_files for insert
      with check (auth.uid() = user_id)
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_files'
      and policyname = 'Users can update their own project files'
  ) then
    execute $policy$
      create policy "Users can update their own project files"
      on public.project_files for update
      using (auth.uid() = user_id)
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'project_files'
      and policyname = 'Users can delete their own project files'
  ) then
    execute $policy$
      create policy "Users can delete their own project files"
      on public.project_files for delete
      using (auth.uid() = user_id)
    $policy$;
  end if;
end
$$;

insert into storage.buckets (id, name, public)
values ('project-files', 'project-files', false)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can upload their own project files'
  ) then
    execute $policy$
      create policy "Users can upload their own project files"
      on storage.objects for insert
      with check (
        bucket_id = 'project-files'
        and auth.uid()::text = (storage.foldername(name))[1]
      )
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can read their own project files'
  ) then
    execute $policy$
      create policy "Users can read their own project files"
      on storage.objects for select
      using (
        bucket_id = 'project-files'
        and auth.uid()::text = (storage.foldername(name))[1]
      )
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'Users can delete their own project files'
  ) then
    execute $policy$
      create policy "Users can delete their own project files"
      on storage.objects for delete
      using (
        bucket_id = 'project-files'
        and auth.uid()::text = (storage.foldername(name))[1]
      )
    $policy$;
  end if;
end
$$;
