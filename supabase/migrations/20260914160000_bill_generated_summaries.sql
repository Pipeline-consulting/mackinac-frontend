-- Generated plain-English bill summaries (direction of effect).
-- Cached against bill_documents.content_hash so an amendment regenerates.
-- bills.description stays the legislature digest; this table is the product summary.

create table if not exists bill_generated_summaries (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills(id) on delete cascade,
  summary text not null,
  source_document_id uuid references bill_documents(id) on delete set null,
  source_content_hash text,
  used_full_text boolean not null default true,
  model_version text,
  created_at timestamptz not null default now(),
  superseded_by uuid references bill_generated_summaries(id)
);

create index if not exists bill_generated_summaries_bill_idx
  on bill_generated_summaries (bill_id, created_at desc);

create index if not exists bill_generated_summaries_active_idx
  on bill_generated_summaries (bill_id)
  where superseded_by is null;

alter table bill_generated_summaries enable row level security;

create policy "bill_generated_summaries readable by authenticated"
  on bill_generated_summaries for select
  to authenticated
  using (true);

-- Writes happen from the backend via the service role (bypasses RLS).
