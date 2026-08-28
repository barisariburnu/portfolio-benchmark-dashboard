with
counts as (
  select
    (select count(*) from "User") as users,
    (select count(*) from "Setting") as settings,
    (select count(*) from "CapitalFlow") as flows,
    (select count(*) from "Trade") as trades,
    (select count(*) from "DividendEvent") as dividends,
    (select count(*) from "BenchmarkDefinition") as benchmarks,
    (select count(*) from "MarketObservation") as market_observations
), totals as (
  select
    coalesce((select sum("amountUSD") from "CapitalFlow"), 0) as flow_usd,
    coalesce((select sum("commissionUSD") from "Trade"), 0) as commission_usd,
    coalesce((select sum("netUSD") from "DividendEvent"), 0) as dividend_net_usd,
    coalesce((select sum(coalesce("grossUSD", "netUSD")) from "DividendEvent"), 0) as dividend_gross_usd,
    coalesce((select sum(coalesce("withholdingUSD", 0)) from "DividendEvent"), 0) as withholding_usd
), user_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to(username, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("passwordHash", 'UTF8'), 'hex')
      || chr(31) || "passwordScheme"::text
      || chr(31) || "sessionVersion"::text
      || chr(31) || coalesce(encode(convert_to("displayName", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || extract(epoch from "createdAt")::text
      || chr(31) || extract(epoch from "updatedAt")::text,
    chr(30) order by id
  ), '')) as user_digest
  from "User"
), setting_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("userId", 'UTF8'), 'hex')
      || chr(31) || encode(convert_to(key, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to(value, 'UTF8'), 'hex')
      || chr(31) || extract(epoch from "updatedAt")::text,
    chr(30) order by "userId", key, id
  ), '')) as setting_digest
  from "Setting"
), capital_flow_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("userId", 'UTF8'), 'hex')
      || chr(31) || kind::text
      || chr(31) || to_char("marketDate", 'YYYY-MM-DD')
      || chr(31) || "amountUSD"::text
      || chr(31) || sequence::text
      || chr(31) || coalesce(encode(convert_to("idempotencyKey", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || coalesce(encode(convert_to(notes, 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || coalesce(extract(epoch from "reversedAt")::text, '<NULL>')
      || chr(31) || coalesce(encode(convert_to("reversalReason", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || extract(epoch from "createdAt")::text
      || chr(31) || extract(epoch from "updatedAt")::text,
    chr(30) order by "userId", "marketDate", sequence, id
  ), '')) as capital_flow_digest
  from "CapitalFlow"
), trade_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("userId", 'UTF8'), 'hex')
      || chr(31) || kind::text
      || chr(31) || encode(convert_to(symbol, 'UTF8'), 'hex')
      || chr(31) || to_char("marketDate", 'YYYY-MM-DD')
      || chr(31) || "priceUSD"::text
      || chr(31) || quantity::text
      || chr(31) || "commissionUSD"::text
      || chr(31) || coalesce(encode(convert_to("capitalFlowId", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || sequence::text
      || chr(31) || coalesce(encode(convert_to("idempotencyKey", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || coalesce(encode(convert_to(notes, 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || coalesce(extract(epoch from "reversedAt")::text, '<NULL>')
      || chr(31) || coalesce(encode(convert_to("reversalReason", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || extract(epoch from "createdAt")::text
      || chr(31) || extract(epoch from "updatedAt")::text,
    chr(30) order by "userId", "marketDate", sequence, id
  ), '')) as trade_digest
  from "Trade"
), dividend_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("userId", 'UTF8'), 'hex')
      || chr(31) || kind::text
      || chr(31) || encode(convert_to(symbol, 'UTF8'), 'hex')
      || chr(31) || to_char("marketDate", 'YYYY-MM-DD')
      || chr(31) || coalesce("grossUSD"::text, '<NULL>')
      || chr(31) || coalesce("withholdingUSD"::text, '<NULL>')
      || chr(31) || "netUSD"::text
      || chr(31) || coalesce("reinvestmentPriceUSD"::text, '<NULL>')
      || chr(31) || coalesce("reinvestedQuantity"::text, '<NULL>')
      || chr(31) || sequence::text
      || chr(31) || coalesce(encode(convert_to("idempotencyKey", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || coalesce(encode(convert_to(notes, 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || coalesce(extract(epoch from "reversedAt")::text, '<NULL>')
      || chr(31) || coalesce(encode(convert_to("reversalReason", 'UTF8'), 'hex'), '<NULL>')
      || chr(31) || extract(epoch from "createdAt")::text
      || chr(31) || extract(epoch from "updatedAt")::text,
    chr(30) order by "userId", "marketDate", sequence, id
  ), '')) as dividend_digest
  from "DividendEvent"
), open_quantities as (
  select md5(coalesce(string_agg(
    encode(convert_to("userId", 'UTF8'), 'hex')
      || chr(31) || encode(convert_to(symbol, 'UTF8'), 'hex')
      || chr(31) || quantity::text,
    chr(30) order by "userId", symbol
  ), '')) as open_quantity_digest
  from (
    select "userId", symbol, sum(quantity) as quantity
    from (
      select "userId", symbol, case when kind = 'BUY' then quantity else -quantity end as quantity
      from "Trade"
      union all
      select "userId", symbol, "reinvestedQuantity" as quantity
      from "DividendEvent" where kind = 'DRIP'
    ) events
    group by "userId", symbol
  ) positions
), benchmark_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("userId", 'UTF8'), 'hex')
      || chr(31) || encode(convert_to(symbol, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to("displayName", 'UTF8'), 'hex')
      || chr(31) || "sortOrder"::text
      || chr(31) || encode(convert_to("methodologyVersion", 'UTF8'), 'hex')
      || chr(31) || extract(epoch from "createdAt")::text
      || chr(31) || extract(epoch from "updatedAt")::text,
    chr(30) order by "userId", "sortOrder", symbol, id
  ), '')) as benchmark_digest
  from "BenchmarkDefinition"
), market_observation_fingerprint as (
  select md5(coalesce(string_agg(
    encode(convert_to(id, 'UTF8'), 'hex')
      || chr(31) || encode(convert_to(symbol, 'UTF8'), 'hex')
      || chr(31) || to_char("marketDate", 'YYYY-MM-DD')
      || chr(31) || encode(convert_to(source, 'UTF8'), 'hex')
      || chr(31) || coalesce("closeUSD"::text, '<NULL>')
      || chr(31) || coalesce("adjustedCloseUSD"::text, '<NULL>')
      || chr(31) || freshness::text
      || chr(31) || extract(epoch from "fetchedAt")::text,
    chr(30) order by symbol, "marketDate", source, id
  ), '')) as market_observation_digest
  from "MarketObservation"
), orphans as (
  select
    (select count(*) from "Setting" s where not exists (select 1 from "User" u where u.id = s."userId"))
    + (select count(*) from "CapitalFlow" f where not exists (select 1 from "User" u where u.id = f."userId"))
    + (select count(*) from "Trade" t where not exists (select 1 from "User" u where u.id = t."userId"))
    + (select count(*) from "DividendEvent" d where not exists (select 1 from "User" u where u.id = d."userId"))
    + (select count(*) from "BenchmarkDefinition" b where not exists (select 1 from "User" u where u.id = b."userId")) as orphan_count
)
select
  counts.*,
  totals.*,
  user_fingerprint.user_digest,
  setting_fingerprint.setting_digest,
  capital_flow_fingerprint.capital_flow_digest,
  trade_fingerprint.trade_digest,
  dividend_fingerprint.dividend_digest,
  open_quantities.open_quantity_digest,
  benchmark_fingerprint.benchmark_digest,
  market_observation_fingerprint.market_observation_digest,
  orphans.orphan_count
from counts, totals, user_fingerprint, setting_fingerprint,
  capital_flow_fingerprint, trade_fingerprint, dividend_fingerprint,
  open_quantities, benchmark_fingerprint, market_observation_fingerprint, orphans;
