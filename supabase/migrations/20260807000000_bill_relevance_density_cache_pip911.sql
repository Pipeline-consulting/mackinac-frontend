-- PIP-911: Cache for on-demand publication density (c2) scores.
-- Relevance (PIP-853) will call compute_c2; cache avoids repeat Pinecone + AI.
-- Writes via service-role key from Mackinac-Research-API (bypasses RLS).

create table if not exists bill_relevance_density_cache (
  bill_id uuid not null references bills(id) on delete cascade,
  algo_version text not null,
  c2 numeric(3,2) not null check (c2 between 0 and 1),
  detail jsonb not null default '{}'::jsonb,
  input_hash text,
  computed_at timestamptz not null default now(),
  primary key (bill_id, algo_version)
);

comment on table bill_relevance_density_cache is
  'PIP-911 on-demand c2 publication density cache keyed by (bill_id, algo_version)';

create index if not exists bill_relevance_density_cache_computed_at_idx
  on bill_relevance_density_cache (computed_at desc);

alter table bill_relevance_density_cache enable row level security;

create policy "bill_relevance_density_cache is publicly readable"
  on bill_relevance_density_cache for select using (true);
