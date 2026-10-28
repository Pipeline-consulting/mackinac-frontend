-- Bill Tracker feed searches were cancelled at the 8s API statement timeout.
--
-- Every policy below called can_access_bill_tracker(auth.uid()) directly.
-- Postgres ran that lookup once per row of every table in the request, so a
-- feed page (bills plus its embedded tables) across all sessions did not finish.
-- Wrapping the call in (select ...) makes it an InitPlan: one check per query.
-- Who the policy allows does not change.
--
-- bill_expert_flags is created by 20261027120000_expert_flags.sql, which is
-- already applied in production and is not in every checkout. Those two
-- policies are altered only when the table is present, so a local replay of
-- this branch still applies.

-- ---------------------------------------------------------------------------
-- bills and the tables the feed embeds or opens with a bill
-- ---------------------------------------------------------------------------

alter policy "bills readable by bill tracker"
  on public.bills
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill history readable by bill tracker"
  on public.bill_status_history
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill documents readable by bill tracker"
  on public.bill_documents
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_michiganvotes readable by bill tracker"
  on public.bill_michiganvotes
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_relevance_scores readable by bill tracker"
  on public.bill_relevance_scores
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_relevance_density_cache readable by bill tracker"
  on public.bill_relevance_density_cache
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_generated_summaries readable by bill tracker"
  on public.bill_generated_summaries
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "ai_position_suggestions readable by bill tracker"
  on public.ai_position_suggestions
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "mcpp_positions readable by bill tracker"
  on public.mcpp_positions
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "mcpp_positions insertable by bill tracker"
  on public.mcpp_positions
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "mcpp_positions updatable by bill tracker"
  on public.mcpp_positions
  using ((select public.can_access_bill_tracker((select auth.uid()))))
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "mcpp_positions deletable by bill tracker"
  on public.mcpp_positions
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_notes readable by bill tracker"
  on public.bill_notes
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_notes insertable by their author"
  on public.bill_notes
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and author_id = (select auth.uid())
  );

alter policy "bill_notes updatable by bill tracker"
  on public.bill_notes
  using ((select public.can_access_bill_tracker((select auth.uid()))))
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_notes deletable by their author"
  on public.bill_notes
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and author_id = (select auth.uid())
  );

alter policy "bill_experts readable by bill tracker"
  on public.bill_experts
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_experts insertable by bill tracker"
  on public.bill_experts
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_experts updatable by bill tracker"
  on public.bill_experts
  using ((select public.can_access_bill_tracker((select auth.uid()))))
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_expert_requests readable by bill tracker"
  on public.bill_expert_requests
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_expert_requests insertable by bill tracker"
  on public.bill_expert_requests
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "bill_expert_requests updatable by bill tracker"
  on public.bill_expert_requests
  using ((select public.can_access_bill_tracker((select auth.uid()))))
  with check ((select public.can_access_bill_tracker((select auth.uid()))));

-- ---------------------------------------------------------------------------
-- saved feed state and views
-- ---------------------------------------------------------------------------

alter policy "bill_feed_state readable by its owner"
  on public.bill_feed_state
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_feed_state insertable by its owner"
  on public.bill_feed_state
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_feed_state updatable by its owner"
  on public.bill_feed_state
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  )
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_feed_views readable by their owner"
  on public.bill_feed_views
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_feed_views insertable by their owner"
  on public.bill_feed_views
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_feed_views updatable by their owner"
  on public.bill_feed_views
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  )
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_feed_views deletable by their owner"
  on public.bill_feed_views
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- personal tags
-- ---------------------------------------------------------------------------

alter policy "bill_user_tags readable by their owner"
  on public.bill_user_tags
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_user_tags insertable by their owner"
  on public.bill_user_tags
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_user_tags deletable by their owner"
  on public.bill_user_tags
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and user_id = (select auth.uid())
  );

alter policy "bill_user_tag_bills readable by tag owner"
  on public.bill_user_tag_bills
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and exists (
      select 1
      from public.bill_user_tags t
      where t.id = tag_id
        and t.user_id = (select auth.uid())
    )
  );

alter policy "bill_user_tag_bills insertable by tag owner"
  on public.bill_user_tag_bills
  with check (
    (select public.can_access_bill_tracker((select auth.uid())))
    and exists (
      select 1
      from public.bill_user_tags t
      where t.id = tag_id
        and t.user_id = (select auth.uid())
    )
  );

alter policy "bill_user_tag_bills deletable by tag owner"
  on public.bill_user_tag_bills
  using (
    (select public.can_access_bill_tracker((select auth.uid())))
    and exists (
      select 1
      from public.bill_user_tags t
      where t.id = tag_id
        and t.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- fiscal analyses
-- ---------------------------------------------------------------------------

alter policy "fiscal analyses readable by bill tracker"
  on public.fiscal_agency_analyses
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "fiscal analysis acts readable by bill tracker"
  on public.fiscal_agency_analysis_public_acts
  using ((select public.can_access_bill_tracker((select auth.uid()))));

alter policy "fiscal analysis bills readable by bill tracker"
  on public.fiscal_agency_analysis_bills
  using ((select public.can_access_bill_tracker((select auth.uid()))));

-- ---------------------------------------------------------------------------
-- expert flags (production only until 20261027120000 is in this checkout)
-- ---------------------------------------------------------------------------

do $expert_flags$
begin
  if to_regclass('public.bill_expert_flags') is null then
    return;
  end if;

  execute $sql$
    alter policy "bill_expert_flags readable by bill tracker"
      on public.bill_expert_flags
      using ((select public.can_access_bill_tracker((select auth.uid()))))
  $sql$;

  execute $sql$
    alter policy "bill_expert_flags deletable by bill tracker"
      on public.bill_expert_flags
      using ((select public.can_access_bill_tracker((select auth.uid()))))
  $sql$;
end
$expert_flags$;
