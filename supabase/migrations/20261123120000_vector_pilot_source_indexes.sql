-- One compact search index per library source (PIP-1500, phase 2).
--
-- Searches limited to one source ("MCL only", "AG opinions only") walked the
-- whole library index (about 195,000 rows) and skipped the rows of other
-- sources. In the production benchmark that missed close matches, or took
-- over 8 seconds and timed out. Each source now has its own small index, so
-- an "MCL only" search walks only the about 50,000 MCL rows.
--
-- Postgres keeps these indexes up to date by itself. A row that is inserted,
-- changed or deleted with one of these sources is added to or removed from
-- the matching index in the same write. No refresh job is needed.
--
-- Size: about 0.66 KB per row, about 0.12 GB for all four. No rows change.
-- The library index from 20261122120000 stays, for searches across all
-- sources and for rows without a source tag.
--
-- match_vector_pilot gets one new argument, match_source. When it is set,
-- the search adds "metadata ->> 'source' = <that source>" as a literal, so the
-- planner can use that source's index. The old function is replaced. Nothing
-- in the app calls it yet; only the read-only benchmark does.
--
-- Building the indexes reads the library vectors once, which takes a few
-- minutes. It blocks writes to vector_pilot only, so apply it away from
-- 12:00 UTC, when the RSS job writes.

set search_path = public, extensions;
-- Session settings for this migration only.
set statement_timeout = 0;
set maintenance_work_mem = '256MB';
set max_parallel_maintenance_workers = 0;

create index if not exists vector_pilot_bq_mcl_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = '' and (metadata ->> 'source') = 'Michigan Compiled Laws';

create index if not exists vector_pilot_bq_ag_opinions_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = '' and (metadata ->> 'source') = 'Michigan Attorney General Opinions';

create index if not exists vector_pilot_bq_articles_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = '' and (metadata ->> 'source') = 'Mackinac Website Publications/Articles';

create index if not exists vector_pilot_bq_fiscal_idx
  on public.vector_pilot
  using hnsw ((binary_quantize(embedding)::bit(3072)) bit_hamming_ops)
  where namespace = '' and (metadata ->> 'source') = 'Michigan House and Senate Fiscal Agency Analyses';

drop function if exists public.match_vector_pilot(
  extensions.vector, text, integer, jsonpath, jsonb, text[], integer, boolean
);

-- Same as 20261122120000, plus match_source (see the header above).
create or replace function public.match_vector_pilot(
  query_embedding extensions.vector,
  match_namespace text,
  match_count integer default 10,
  filter_path jsonpath default null,
  filter_vars jsonb default '{}'::jsonb,
  exclude_ids text[] default null,
  candidate_count integer default null,
  exact boolean default false,
  match_source text default null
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
  perform set_config('hnsw.ef_search', cand::text, true);
  perform set_config('hnsw.iterative_scan', 'relaxed_order', true);

  -- Namespace and source go in as literals (format %L) so the planner can
  -- match the partial index for that namespace or source.
  where_sql := format(
    'v.namespace = %L
       and ($2 is null or not (v.id = any($2)))
       and ($3 is null or jsonb_path_match(v.metadata, $3, $4))',
    match_namespace
  );
  if match_source is not null then
    where_sql := where_sql || format(' and (v.metadata ->> ''source'') = %L', match_source);
  end if;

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
  'PIP-1500: vector search on vector_pilot. Compact (binary) HNSW short list, then exact cosine re-rank. match_source uses the per-source library index. score = 1 - cosine distance. Service role only.';

revoke all on function public.match_vector_pilot(
  extensions.vector, text, integer, jsonpath, jsonb, text[], integer, boolean, text
) from public, anon, authenticated;
grant execute on function public.match_vector_pilot(
  extensions.vector, text, integer, jsonpath, jsonb, text[], integer, boolean, text
) to service_role;
