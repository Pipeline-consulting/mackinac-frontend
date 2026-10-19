-- Rows that belong to dev@mackinac.org. The bootstrap script runs this after
-- the Auth user exists. `supabase db reset` does not run this file.

insert into public.user_roles (user_id, role)
select id, 'admin'::public.app_role
from auth.users
where lower(email) = 'dev@mackinac.org'
on conflict (user_id, role) do nothing;

insert into public.user_roles (user_id, role)
select id, 'bill_tracker'::public.app_role
from auth.users
where lower(email) = 'dev@mackinac.org'
on conflict (user_id, role) do nothing;

update public.profiles
set role = 'admin',
    name = 'Local Dev',
    setup_completed = true
where id in (
  select id from auth.users where lower(email) = 'dev@mackinac.org'
);

insert into public.projects (id, user_id, title, description)
select
  '66666666-6666-4666-8666-666666666666',
  id,
  'Local sample project',
  'Created by the local bootstrap. Safe to edit.'
from auth.users
where lower(email) = 'dev@mackinac.org'
on conflict (id) do nothing;

insert into public.project_notes (project_id, user_id, title, content)
select
  '66666666-6666-4666-8666-666666666666',
  id,
  'Getting started',
  'This note exists so the project screen is not empty.'
from auth.users
where lower(email) = 'dev@mackinac.org'
  and not exists (
    select 1 from public.project_notes
    where project_id = '66666666-6666-4666-8666-666666666666'
      and title = 'Getting started'
  );

insert into public.ideas (id, user_id, title, description, status)
select
  '77777777-7777-4777-8777-777777777777',
  id,
  'Local fixture idea',
  'A sample idea so the ideas board is not empty.',
  'new'
from auth.users
where lower(email) = 'dev@mackinac.org'
on conflict (id) do nothing;

insert into public.meeting_events (
  id, user_id, title, donor_name, meeting_type, scheduled_at, status
)
select
  '88888888-8888-4888-8888-888888888888',
  id,
  'Local fixture meeting',
  'Sample donor',
  'local-dev',
  timezone('utc'::text, now()) + interval '1 day',
  'scheduled'
from auth.users
where lower(email) = 'dev@mackinac.org'
on conflict (id) do nothing;

insert into public.bill_notes (id, bill_id, content, is_pinned, author_id)
select
  '55555555-5555-4555-8555-555555555555',
  '11111111-1111-4111-8111-111111111111',
  'Local fixture note. Safe to edit or delete.',
  true,
  id
from auth.users
where lower(email) = 'dev@mackinac.org'
on conflict (id) do nothing;

update public.mcpp_positions
set set_by = (
  select id from auth.users where lower(email) = 'dev@mackinac.org'
)
where bill_id = '11111111-1111-4111-8111-111111111111';
