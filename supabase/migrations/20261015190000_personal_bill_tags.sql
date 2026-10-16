-- Personal bill tags replace public/private visibility.
--
-- Apply this only after the SPA that no longer reads or writes
-- mcpp_positions.is_published is deployed. An older open tab selects that
-- column on every feed load and will error until refresh.
--
-- Private rows (is_published = false) become a shared note so the fact is
-- kept, then the visibility columns and their trigger go away. Tags are
-- per user: another bill-tracker user cannot read them.

-- ---------------------------------------------------------------------------
-- Preserve private bills as notes, then drop visibility
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1
    from public.mcpp_positions
    where is_published is false
      and set_by is null
  ) then
    raise exception
      'private mcpp_positions row has null set_by; a note author is required';
  end if;
end
$$;

insert into public.bill_notes (bill_id, content, author_id)
select p.bill_id, 'Position kept private', p.set_by
from public.mcpp_positions p
where p.is_published is false
  and p.set_by is not null
  and not exists (
    select 1
    from public.bill_notes n
    where n.bill_id = p.bill_id
      and n.content = 'Position kept private'
  );

drop trigger if exists mcpp_positions_track_previous_visibility
  on public.mcpp_positions;

drop function if exists public.mcpp_positions_track_previous_visibility();

alter table public.mcpp_positions
  drop column if exists previous_is_published;

alter table public.mcpp_positions
  drop column if exists is_published;

-- ---------------------------------------------------------------------------
-- bill_user_tags — a user's saved tag names
-- ---------------------------------------------------------------------------

create table if not exists public.bill_user_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint bill_user_tags_name_len
    check (char_length(btrim(name)) between 1 and 40)
);

create unique index if not exists bill_user_tags_user_name_key
  on public.bill_user_tags (user_id, lower(btrim(name)));

comment on table public.bill_user_tags is
  'Saved bill tags for one user. Names are unique per user, case-insensitively. Not shared.';

alter table public.bill_user_tags enable row level security;

create policy "bill_user_tags readable by their owner"
  on public.bill_user_tags for select
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_user_tags insertable by their owner"
  on public.bill_user_tags for insert
  to authenticated
  with check (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_user_tags deletable by their owner"
  on public.bill_user_tags for delete
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- bill_user_tag_bills — which of the user's tags are on a bill
-- ---------------------------------------------------------------------------

create table if not exists public.bill_user_tag_bills (
  tag_id uuid not null references public.bill_user_tags(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tag_id, bill_id)
);

create index if not exists bill_user_tag_bills_bill_idx
  on public.bill_user_tag_bills (bill_id);

comment on table public.bill_user_tag_bills is
  'Assigns a personal tag to a bill. Ownership is the parent tag''s user_id.';

alter table public.bill_user_tag_bills enable row level security;

create policy "bill_user_tag_bills readable by tag owner"
  on public.bill_user_tag_bills for select
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and exists (
      select 1
      from public.bill_user_tags t
      where t.id = tag_id
        and t.user_id = auth.uid()
    )
  );

create policy "bill_user_tag_bills insertable by tag owner"
  on public.bill_user_tag_bills for insert
  to authenticated
  with check (
    public.can_access_bill_tracker(auth.uid())
    and exists (
      select 1
      from public.bill_user_tags t
      where t.id = tag_id
        and t.user_id = auth.uid()
    )
  );

create policy "bill_user_tag_bills deletable by tag owner"
  on public.bill_user_tag_bills for delete
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and exists (
      select 1
      from public.bill_user_tags t
      where t.id = tag_id
        and t.user_id = auth.uid()
    )
  );
