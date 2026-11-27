-- AI suggests departments for a bill; a person accepts or edits (PIP-1526).
--
-- The API stores one suggestion per bill here (service role). The AI never
-- writes mcpp_positions.department: a person does, from bill detail. When
-- they save a department, the trigger below records what they chose on the
-- bill's open suggestion: 'accepted' when it matches the suggestion,
-- 'edited' when it does not. Later suggestions use those choices as
-- examples, so they improve without training a model.

create table if not exists public.ai_department_suggestions (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,

  -- Suggested slugs, at most two. Empty means no clear department.
  departments text[] not null default '{}'
    constraint ai_department_suggestions_max_two check (coalesce(array_length(departments, 1), 0) <= 2),
  -- [{"slug": "...", "reason": "..."}]
  reasons jsonb not null default '[]'::jsonb,

  model_version text,
  -- Active departments when this was generated, {slug: label}. A change to
  -- the list makes the API generate a new suggestion.
  taxonomy jsonb not null default '{}'::jsonb,
  -- Bills shown to the model as examples.
  example_bill_ids uuid[] not null default '{}',

  created_at timestamptz not null default now(),
  superseded_by uuid references public.ai_department_suggestions(id),

  -- What the person saved after seeing the suggestion.
  outcome text
    constraint ai_department_suggestions_outcome check (outcome in ('accepted', 'edited')),
  final_departments text[],
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz
);

create index if not exists ai_department_suggestions_active_idx
  on public.ai_department_suggestions (bill_id)
  where superseded_by is null;

create index if not exists ai_department_suggestions_outcome_idx
  on public.ai_department_suggestions (outcome)
  where outcome is not null;

alter table public.ai_department_suggestions enable row level security;

-- Stated explicitly, as for bill_department_follows; RLS below decides which
-- rows. Default privileges already grant it on this project.
grant select on public.ai_department_suggestions to authenticated;

-- Readable with Bill Tracker access. Only the API writes (service role).
create policy "ai_department_suggestions readable by bill tracker"
  on public.ai_department_suggestions for select
  to authenticated
  using ((select public.can_access_bill_tracker((select auth.uid()))));

-- Record the person's choice on the bill's open suggestion. Clearing a
-- bill's departments is not a choice and is skipped. Departments are
-- compared as sets, so order does not matter.
create or replace function public.ai_department_suggestions_record_outcome()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.department is null or cardinality(new.department) = 0 then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.department is not distinct from old.department then
    return new;
  end if;

  update public.ai_department_suggestions s
  set
    final_departments = new.department,
    outcome = case
      when s.departments @> new.department and new.department @> s.departments
        then 'accepted'
      else 'edited'
    end,
    resolved_by = auth.uid(),
    resolved_at = now()
  where s.bill_id = new.bill_id
    and s.superseded_by is null
    and s.outcome is null;

  return new;
end;
$$;

revoke all on function public.ai_department_suggestions_record_outcome() from public, anon, authenticated;

create trigger mcpp_positions_record_department_suggestion
  after insert or update of department on public.mcpp_positions
  for each row execute function public.ai_department_suggestions_record_outcome();
