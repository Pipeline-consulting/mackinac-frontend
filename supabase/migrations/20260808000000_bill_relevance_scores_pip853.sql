-- PIP-853: Persist combined bill relevance scores (c1–c3 in v1).
-- Writes via service-role key from Mackinac-Research-API (bypasses RLS).
-- Consumers: get-bill-list / BillCard (PIP-683 / PIP-685) when ready.

create table if not exists bill_relevance_scores (
  bill_id uuid primary key references bills(id) on delete cascade,
  score smallint not null check (score between 0 and 100),
  website_topics text[] not null default '{}',
  components jsonb not null default '{}'::jsonb,
  data_completeness numeric(3,2) not null,
  computed_at timestamptz not null default now(),
  algo_version text not null
);

comment on table bill_relevance_scores is
  'PIP-853 relevance % per bill (c1 topic match, c2 publication density, c3 MCL overlap; c4/c5 null in v1)';

create index if not exists bill_relevance_scores_score_idx
  on bill_relevance_scores (score desc);

create index if not exists bill_relevance_scores_computed_at_idx
  on bill_relevance_scores (computed_at desc);

alter table bill_relevance_scores enable row level security;

create policy "bill_relevance_scores is publicly readable"
  on bill_relevance_scores for select using (true);
