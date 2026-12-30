-- PIP-1664: an expert's request counts as answered when the expert answers on
-- the bill itself, not only through the reply form.
--
-- Until now only submit-expert-response (the email link and the reply form)
-- moved a request out of "pending". Experts also answer by setting the bill's
-- position or priority themselves, or by flagging the bill to another expert.
-- Those actions left the request pending, so My bills kept showing it as
-- waiting.
--
-- After this migration:
-- * The assigned expert sets the bill's position or priority → their pending
--   request is answered with those values (response_source 'bill_page'). A
--   later save on the bill page by the same expert updates that answer, so
--   setting position and priority in two separate saves keeps both. An answer
--   from the reply form ('form') is never overwritten.
-- * The assigned expert flags the bill to another expert → their pending
--   request is answered as passed on (response_source 'flag'), with the flag
--   note as the reasoning. The flagged expert still gets only the FYI flag.
-- * Someone other than the assigned expert changing the position leaves the
--   request open: it was addressed to the expert.
--
-- Only the live request can be pending (one pending request per bill), so the
-- pending match never touches an older request.

alter table public.bill_expert_requests
  add column if not exists response_source text;

alter table public.bill_expert_requests
  drop constraint if exists bill_expert_requests_response_source_check,
  add constraint bill_expert_requests_response_source_check
    check (response_source is null or response_source in ('form', 'bill_page', 'flag'));

comment on column public.bill_expert_requests.response_source is
  'How the expert answered: form (email link / reply form), bill_page (set the bill''s position or priority), flag (passed the bill to another expert). Null on answers from before PIP-1664.';

-- Position or priority saved on the bill by the assigned expert.
create or replace function public.mcpp_positions_answer_expert_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_email text;
begin
  -- Edge functions write with the service role (no auth.uid()): those writes
  -- are assignments, not answers.
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and new.position is not distinct from old.position
     and new.priority is not distinct from old.priority then
    return new;
  end if;

  if new.position is null and new.priority is null then
    return new;
  end if;

  select email into actor_email from auth.users where id = auth.uid();
  if actor_email is null then
    return new;
  end if;

  update public.bill_expert_requests r
     set status = 'responded',
         response_position = new.position,
         response_priority = new.priority,
         response_source = 'bill_page',
         responded_at = case when r.status = 'pending' then now() else r.responded_at end
   where r.bill_id = new.bill_id
     and lower(r.expert_email) = lower(actor_email)
     and (
       r.status = 'pending'
       or (r.status = 'responded' and r.response_source = 'bill_page')
     );

  return new;
end;
$$;

drop trigger if exists mcpp_positions_answer_expert_request on public.mcpp_positions;

create trigger mcpp_positions_answer_expert_request
  after insert or update on public.mcpp_positions
  for each row execute function public.mcpp_positions_answer_expert_request();

-- Bill flagged to another expert by the assigned expert. Flags are inserted by
-- send-expert-flag with the service role, so the flagger comes from
-- flagged_by, not auth.uid().
create or replace function public.bill_expert_flags_answer_expert_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_email text;
  passed_to text;
begin
  if new.flagged_by is null then
    return new;
  end if;

  select email into actor_email from auth.users where id = new.flagged_by;
  if actor_email is null then
    return new;
  end if;

  select trim(first_name || ' ' || last_name) into passed_to
    from public.bill_experts where id = new.expert_id;

  update public.bill_expert_requests r
     set status = 'responded',
         response_source = 'flag',
         response_reasoning = 'Passed to ' || coalesce(passed_to, 'another expert')
           || coalesce(': ' || nullif(trim(new.note), ''), ''),
         responded_at = now()
   where r.bill_id = new.bill_id
     and r.status = 'pending'
     and lower(r.expert_email) = lower(actor_email);

  return new;
end;
$$;

drop trigger if exists bill_expert_flags_answer_expert_request on public.bill_expert_flags;

create trigger bill_expert_flags_answer_expert_request
  after insert on public.bill_expert_flags
  for each row execute function public.bill_expert_flags_answer_expert_request();

-- Backfill: requests already answered on the bill page or by a flag before
-- this migration. Same rules as the triggers, timed at the original answer.
-- A no-op where nothing matches (e.g. staging).

-- Bill-page answers whose position was set by the expert after the request.
update public.bill_expert_requests r
   set status = 'responded',
       response_position = p.position,
       response_priority = p.priority,
       response_source = 'bill_page',
       responded_at = p.updated_at
  from public.mcpp_positions p
  join auth.users u on u.id = p.set_by
 where p.bill_id = r.bill_id
   and r.status = 'pending'
   and lower(u.email) = lower(r.expert_email)
   and p.set_at > r.requested_at
   and (p.position is not null or p.priority is not null);

-- Flags sent by the expert after the request.
update public.bill_expert_requests r
   set status = 'responded',
       response_source = 'flag',
       response_reasoning = 'Passed to ' || coalesce(trim(e.first_name || ' ' || e.last_name), 'another expert')
         || coalesce(': ' || nullif(trim(f.note), ''), ''),
       responded_at = f.flagged_at
  from public.bill_expert_flags f
  join auth.users u on u.id = f.flagged_by
  left join public.bill_experts e on e.id = f.expert_id
 where f.bill_id = r.bill_id
   and r.status = 'pending'
   and lower(u.email) = lower(r.expert_email)
   and f.flagged_at > r.requested_at;

-- HB 5964 (prod): James Hohman rated it Unimportant (his email of Dec 10).
-- A priority-only save keeps the earlier set_by stamp (PIP-1643), so the
-- generic rule above cannot see that he made it. Matched by id, so it is a
-- no-op on any other database.
update public.bill_expert_requests r
   set status = 'responded',
       response_position = p.position,
       response_priority = p.priority,
       response_source = 'bill_page',
       responded_at = p.updated_at
  from public.mcpp_positions p
 where r.id = '235f68f7-ee24-442d-a182-5ef2dd6e6246'
   and p.bill_id = r.bill_id
   and r.status = 'pending'
   and p.priority is not null;
