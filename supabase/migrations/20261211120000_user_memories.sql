-- PIP-1640: let JACK remember short facts about each user across chats.
--
-- After each chat answer the Research API picks out lasting facts (role, topics,
-- preferences, bills or projects the user follows) and saves them here, one row
-- per fact. Chat and the project assistant read them back into the prompt.
-- Users see, edit, add and delete their own facts on Settings > Memory, and can
-- turn memory off with profiles.memory_enabled.
--
-- Rows are personal: nobody else can read or change them. The Research API uses
-- the service role (bypasses RLS) and always filters by user_id in code.
--
-- The SPA treats a missing table as "nothing saved", so this can be applied
-- before or after the frontend ships.

-- ---------------------------------------------------------------------------
-- user_memories — one short fact per row
-- ---------------------------------------------------------------------------

create table if not exists public.user_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  content text not null,
  tag text not null default 'other',
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_memories_content_len
    check (char_length(btrim(content)) between 1 and 300),
  constraint user_memories_tag_valid
    check (tag in ('topic', 'preference', 'bill', 'project', 'other')),
  constraint user_memories_source_valid
    check (source in ('auto', 'explicit', 'manual'))
);

comment on table public.user_memories is
  'Short facts JACK remembers about a user across chats. source: auto = picked up from a chat, explicit = the user said "remember", manual = typed on Settings > Memory.';

create index if not exists user_memories_user_updated_idx
  on public.user_memories (user_id, updated_at desc);

alter table public.user_memories enable row level security;

grant select, insert, update, delete on table public.user_memories to authenticated;

create policy "user_memories readable by its owner"
  on public.user_memories for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "user_memories insertable by its owner"
  on public.user_memories for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "user_memories updatable by its owner"
  on public.user_memories for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "user_memories deletable by its owner"
  on public.user_memories for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- profiles.memory_enabled — the user's on/off switch (on by default)
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists memory_enabled boolean not null default true;

comment on column public.profiles.memory_enabled is
  'When false, JACK neither saves new facts to user_memories nor reads them into chat.';
