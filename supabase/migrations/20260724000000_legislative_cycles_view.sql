-- Bill Feed session dropdown — distinct legislative cycles with bill counts.
-- Frontend reads via PostgREST: .from("legislative_cycles").select("*")

create or replace view public.legislative_cycles
with (security_invoker = true)
as
select
  legislative_cycle,
  count(*)::bigint as bill_count
from public.bills
group by legislative_cycle;

grant select on public.legislative_cycles to anon, authenticated;
