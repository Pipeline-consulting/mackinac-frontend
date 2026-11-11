-- Allow the 1837 adjourned session on session_law_acts.
-- Those ten public acts share act numbers with the 1837 regular session.
-- The unique key stays (act_year, act_number, session_type). This only adds
-- 'adjourned' to the session_type check. Existing rows use regular, extra,
-- first_extra, and second_extra, and those values stay allowed.

alter table public.session_law_acts
  drop constraint if exists session_law_acts_session_type_check;

alter table public.session_law_acts
  add constraint session_law_acts_session_type_check
  check (session_type in (
    'regular',
    'extra',
    'first_extra',
    'second_extra',
    'adjourned'
  ));
