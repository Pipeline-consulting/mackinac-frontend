-- Only admins add or change Bill Tracker experts (PIP-1518). Everyone with the
-- Bill Tracker still reads the roster to pick from it, so the select policy is
-- unchanged. There is no delete policy: removing an expert means deactivating
-- them, since requests and flags keep pointing at the row. Edge functions use
-- the service role and are not affected.

alter policy "bill_experts insertable by bill tracker"
  on public.bill_experts
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'admin'))
  );

alter policy "bill_experts updatable by bill tracker"
  on public.bill_experts
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'admin'))
  )
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and (select public.has_role((select auth.uid()), 'admin'))
  );

alter policy "bill_experts insertable by bill tracker" on public.bill_experts
  rename to "bill_experts insertable by admins";

alter policy "bill_experts updatable by bill tracker" on public.bill_experts
  rename to "bill_experts updatable by admins";
