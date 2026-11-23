-- Compact vector search for vector_pilot (PIP-1500, phase 2).
--
-- vector_pilot holds a copy of every Pinecone vector: 3,072 numbers each,
-- about 848,000 rows. A full-size search index on those numbers would be
-- about 5 GB, far more than the database's memory. So this migration indexes
-- a compact copy instead: each vector is reduced to 3,072 bits (384 bytes,
-- "binary quantization"). All indexes together are under 1 GB.
--
-- A search walks the compact index to pick a short list of candidates, then
-- re-ranks that list with the full 3,072 numbers (exact cosine). So the
-- final order and scores come from the full vectors.
--
-- One partial index per namespace, so a bills search never walks library
-- vectors. mcpp-position (751 rows) is small enough to scan, so it has no
-- index.
--
-- Nothing in the app calls match_vector_pilot yet. Chat still searches
-- Pinecone. No rows are changed.
--
-- Building the indexes reads every vector once. That takes a few minutes and
-- blocks writes to vector_pilot only (the daily RSS job at 12:00 UTC is
-- the only writer), so apply it away from that time.

set search_path = public, extensions;
-- Session settings for this migration only. They are not saved on the database.
set statement_timeout = 0;
-- Enough to build the largest index (bills, ~0.2 GB) in memory, while
-- leaving room on the 2 GB Small compute. No parallel workers: a parallel
-- build reserves shared memory equal to maintenance_work_mem on top.
set maintenance_work_mem = '256MB';
set max_parallel_maintenance_workers = 0;

create index if not exists vector_pilot_bq_library_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = '';

create index if not exists vector_pilot_bq_bills_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = 'michigan-bills';

create index if not exists vector_pilot_bq_court_opinions_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = 'michigan-court-opinions';

create index if not exists vector_pilot_bq_session_laws_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = 'historical-session-laws';

-- Search one namespace. Returns the closest rows with score = cosine
-- similarity (1 = same direction), the same scale Pinecone returns.
--
--   query_embedding  the 3,072-number query vector
--   match_namespace  '' (library), 'michigan-bills', 'michigan-court-opinions',
--                    'historical-session-laws', or 'mcpp-position'
--   match_count      rows to return
--   filter_path      optional jsonpath predicate on metadata, e.g.
--                    '$.source == $v0 && $.year >= $v1'
--   filter_vars      values for the $v names in filter_path
--   exclude_ids      ids to leave out (Pinecone's {"id": {"$nin": [...]}})
--   candidate_count  short-list size before the exact re-rank
--                    (default 10 x match_count, at least 40, at most 1000)
--   exact            true skips the compact index and ranks every matching
--                    row by the full vector; for very narrow filters that
--                    leave too few rows on the index path
create or replace function public.match_vector_pilot(
  query_embedding extensions.vector,
  match_namespace text,
  match_count integer default 10,
  filter_path jsonpath default null,
  filter_vars jsonb default '{}'::jsonb,
  exclude_ids text[] default null,
  candidate_count integer default null,
  exact boolean default false
)
returns table (id text, score double precision, content text, metadata jsonb)
language plpgsql
stable
set search_path = public, extensions
as $$
declare
  k integer := least(greatest(coalesce(match_count, 10), 1), 200);
  cand integer;
  where_sql text;
begin
  if vector_dims(query_embedding) <> 3072 then
    raise exception 'match_vector_pilot: query_embedding must have 3072 dimensions, got %',
      vector_dims(query_embedding);
  end if;

  cand := least(greatest(coalesce(candidate_count, k * 10), k, 40), 1000);
  -- Transaction-local: walk enough of the graph to fill the short list, and
  -- keep walking past rows the filter rejects.
  perform set_config('hnsw.ef_search', cand::text, true);
  perform set_config('hnsw.iterative_scan', 'relaxed_order', true);

  -- The namespace is written into the SQL as a literal (format %L) so the
  -- planner can match the partial index for that namespace.
  where_sql := format(
    'v.namespace = %L
       and ($2 is null or not (v.id = any($2)))
       and ($3 is null or jsonb_path_match(v.metadata, $3, $4))',
    match_namespace
  );

  if exact then
    return query execute format(
      'select v.id, 1 - (v.embedding <=> $1), v.content, v.metadata
         from public.vector_pilot v
        where %s
        order by v.embedding <=> $1
        limit $5',
      where_sql
    )
    using query_embedding, exclude_ids, filter_path, filter_vars, k;
  else
    return query execute format(
      'with candidates as (
         select v.id
           from public.vector_pilot v
          where %s
          order by binary_quantize(v.embedding)::bit(3072)
                   <~> binary_quantize($1)::bit(3072)
          limit $6
       )
       select v.id, 1 - (v.embedding <=> $1), v.content, v.metadata
         from public.vector_pilot v
         join candidates c on c.id = v.id
        order by v.embedding <=> $1
        limit $5',
      where_sql
    )
    using query_embedding, exclude_ids, filter_path, filter_vars, k, cand;
  end if;
end;
$$;

comment on function public.match_vector_pilot is
  'PIP-1500: vector search on vector_pilot. Compact (binary) HNSW short list, then exact cosine re-rank. score = 1 - cosine distance. Service role only.';

-- Service role only, like the table.
revoke all on function public.match_vector_pilot(
  extensions.vector, text, integer, jsonpath, jsonb, text[], integer, boolean
) from public, anon, authenticated;
grant execute on function public.match_vector_pilot(
  extensions.vector, text, integer, jsonpath, jsonb, text[], integer, boolean
) to service_role;
