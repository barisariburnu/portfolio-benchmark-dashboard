with selected_settings as (
  select
    u.id as "userId",
    coalesce(
      nullif(btrim(ordered_setting.value), ''),
      nullif(btrim(original_setting.value), ''),
      nullif(btrim(single_setting.value), '')
    ) as symbol_list,
    coalesce(
      ordered_setting."updatedAt",
      original_setting."updatedAt",
      single_setting."updatedAt",
      now()
    ) as source_updated_at,
    case
      when nullif(btrim(ordered_setting.value), '') is not null then false
      when nullif(btrim(original_setting.value), '') is not null then false
      else true
    end as is_single
  from "User" u
  left join "Setting" ordered_setting
    on ordered_setting."userId" = u.id and lower(ordered_setting.key) = 'benchmark_symbols'
  left join "Setting" original_setting
    on original_setting."userId" = u.id and lower(original_setting.key) = 'benchmarks'
  left join "Setting" single_setting
    on single_setting."userId" = u.id and lower(single_setting.key) = 'benchmark_symbol'
), candidates as (
  select
    selected."userId",
    upper(btrim(item.symbol)) as symbol,
    item.ordinality,
    selected.source_updated_at,
    selected.is_single
  from selected_settings selected
  cross join lateral regexp_split_to_table(selected.symbol_list, ',')
    with ordinality as item(symbol, ordinality)
  where selected.symbol_list is not null
    and btrim(item.symbol) <> ''
    and (not selected.is_single or item.ordinality = 1)
), distinct_candidates as (
  select *, row_number() over (
    partition by "userId", symbol order by ordinality
  ) as duplicate_rank
  from candidates
), ordered_candidates as (
  select
    candidate."userId",
    candidate.symbol,
    row_number() over (
      partition by candidate."userId" order by candidate.ordinality
    ) - 1 as sort_order,
    candidate.source_updated_at
  from distinct_candidates candidate
  where candidate.duplicate_rank = 1
), named_candidates as (
  select
    candidate.*,
    coalesce(
      nullif(btrim(symbol_name.value), ''),
      case when count(*) over (partition by candidate."userId") = 1
        then nullif(btrim(generic_name.value), '') end,
      candidate.symbol
    ) as display_name
  from ordered_candidates candidate
  left join "Setting" symbol_name
    on symbol_name."userId" = candidate."userId"
    and lower(symbol_name.key) = lower('benchmark_name_' || candidate.symbol)
  left join "Setting" generic_name
    on generic_name."userId" = candidate."userId"
    and lower(generic_name.key) = 'benchmark_name'
)
insert into "BenchmarkDefinition" (
  id, "userId", symbol, "displayName", "sortOrder", "methodologyVersion", "createdAt", "updatedAt"
)
select
  'legacy-benchmark:' || "userId" || ':' || symbol,
  "userId",
  symbol,
  display_name,
  sort_order,
  'pure-adjusted-close',
  source_updated_at,
  source_updated_at
from named_candidates
on conflict ("userId", symbol) do update set
  "displayName" = excluded."displayName",
  "sortOrder" = excluded."sortOrder",
  "methodologyVersion" = excluded."methodologyVersion",
  "updatedAt" = excluded."updatedAt";
