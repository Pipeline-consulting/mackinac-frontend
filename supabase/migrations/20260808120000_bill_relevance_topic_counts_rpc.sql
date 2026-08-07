-- PIP-685 / PIP-853: One-shot SQL aggregate for c1 topic bill counts.
-- Replaces PostgREST page-scans of bills + bill_michiganvotes in
-- load_topic_bill_counts (Mackinac-Research-API).
--
-- Semantics match resolve_bill_tags: impact_areas if present, else BMV topics.
-- Prefix → website_topics via mv_prefix_website_topic_map (PIP-908).

create or replace function public.bill_relevance_topic_counts()
returns table (website_topic text, bill_count bigint)
language sql
stable
as $$
  with bill_tags as (
    select b.id as bill_id, b.impact_areas as tags
    from bills b
    where b.impact_areas is not null and cardinality(b.impact_areas) > 0
    union all
    select bmv.bill_id, bmv.topics
    from bill_michiganvotes bmv
    join bills b on b.id = bmv.bill_id
    where (b.impact_areas is null or cardinality(b.impact_areas) = 0)
      and bmv.topics is not null and cardinality(bmv.topics) > 0
  ),
  prefixes as (
    select
      bt.bill_id,
      case
        when position(':' in tag) > 0 then nullif(trim(split_part(tag, ':', 1)), '')
        when exists (
          select 1 from mv_prefix_website_topic_map m
          where m.topic_prefix = tag
        ) then tag
        else null
      end as topic_prefix
    from bill_tags bt
    cross join lateral unnest(bt.tags) as tag
  )
  select
    t.website_topic,
    count(distinct p.bill_id)::bigint as bill_count
  from prefixes p
  join mv_prefix_website_topic_map map
    on map.topic_prefix = p.topic_prefix
   and coalesce(map.is_unmapped, false) = false
  cross join lateral unnest(map.website_topics) as t(website_topic)
  where p.topic_prefix is not null
    and t.website_topic is not null
    and t.website_topic <> ''
  group by t.website_topic
  order by t.website_topic;
$$;

comment on function public.bill_relevance_topic_counts() is
  'PIP-853 c1 helper: distinct bill counts per website topic (impact_areas else BMV topics)';

grant execute on function public.bill_relevance_topic_counts() to anon, authenticated, service_role;
