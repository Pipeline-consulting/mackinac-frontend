-- PIP-1315: keep the Bill Tracker filters and sort per user, and let users save
-- named views.
--
-- Both tables hold a canonical feed query string (the same keys the /feed URL
-- uses, e.g. "impact=Energy&sort=oldest"), so a stored state or view is applied
-- by writing it back into the URL. Rows are personal: nobody else can read or
-- change them. Nothing here touches bills, positions or any existing table.
--
-- The SPA treats a missing table as "nothing saved", so this can be applied
-- before or after the frontend ships.

-- ---------------------------------------------------------------------------
-- bill_feed_state — the query the user last left the feed on
-- ---------------------------------------------------------------------------

create table if not exists public.bill_feed_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_query text not null default '',
  updated_at timestamptz not null default now()
);

comment on table public.bill_feed_state is
  'The Bill Tracker filters, sort and search a user last had open. One row per user. Empty string means they cleared everything.';

alter table public.bill_feed_state enable row level security;

create policy "bill_feed_state readable by its owner"
  on public.bill_feed_state for select
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_feed_state insertable by its owner"
  on public.bill_feed_state for insert
  to authenticated
  with check (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_feed_state updatable by its owner"
  on public.bill_feed_state for update
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  )
  with check (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- bill_feed_views — a user's named saved views
-- ---------------------------------------------------------------------------

create table if not exists public.bill_feed_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  query text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bill_feed_views_name_len
    check (char_length(btrim(name)) between 1 and 60),
  constraint bill_feed_views_query_not_empty
    check (char_length(btrim(query)) > 0)
);

create unique index if not exists bill_feed_views_user_name_key
  on public.bill_feed_views (user_id, lower(btrim(name)));

-- At most one default view per user.
create unique index if not exists bill_feed_views_one_default_key
  on public.bill_feed_views (user_id)
  where is_default;

comment on table public.bill_feed_views is
  'Named Bill Tracker views (filters + sort) for one user. Names are unique per user, case-insensitively. Not shared.';

alter table public.bill_feed_views enable row level security;

create policy "bill_feed_views readable by their owner"
  on public.bill_feed_views for select
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_feed_views insertable by their owner"
  on public.bill_feed_views for insert
  to authenticated
  with check (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_feed_views updatable by their owner"
  on public.bill_feed_views for update
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  )
  with check (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );

create policy "bill_feed_views deletable by their owner"
  on public.bill_feed_views for delete
  to authenticated
  using (
    public.can_access_bill_tracker(auth.uid())
    and user_id = auth.uid()
  );
