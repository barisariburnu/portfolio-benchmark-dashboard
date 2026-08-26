import Decimal from "decimal.js"

import { MetricCard, type MetricState } from "./metric-card"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { formatMarketDate, formatMoney, formatPercent, formatSignedMoney, type DashboardCurrency } from "@/lib/format-financial"

function stateFromIssues(issues: PortfolioAnalysisDto["qualityIssues"]): MetricState {
  if (issues.some((issue) => issue.code === "MISSING_PRICE" || issue.code === "MISSING_FX")) return "partial"
  if (issues.some((issue) => issue.code === "STALE" || issue.code === "FALLBACK_DATE")) return "stale"
  return "fresh"
}

export function KpiGrid({
  analysis,
  currency,
  onNavigate,
}: {
  analysis: PortfolioAnalysisDto
  currency: DashboardCurrency
  onNavigate: (tab: "dividends" | "benchmark") => void
}) {
  const { portfolio, dividends } = analysis
  const asOf = formatMarketDate(analysis.asOf)
  const primaryBenchmark = analysis.benchmarks[0]
  const returnMetric = currency === "TRY" ? portfolio.simpleReturnTRY : portfolio.simpleReturn
  const gain = currency === "TRY" ? portfolio.gainTRY : portfolio.gainUSD
  const value = currency === "TRY" ? portfolio.valueTRY : portfolio.valueUSD
  const contribution = currency === "TRY" ? portfolio.netContributedTRY : portfolio.netContributedUSD
  const dividendValue = currency === "TRY" ? dividends.lifetimeNetTRY : dividends.lifetimeNetUSD
  const dividendYtd = currency === "TRY" ? dividends.yearToDateNetTRY : dividends.yearToDateNetUSD
  const benchmarkValue = currency === "TRY" ? primaryBenchmark?.valueTRY : primaryBenchmark?.valueUSD
  const benchmarkDifference = currency === "TRY"
    ? primaryBenchmark?.differenceFromPortfolioTRY
    : primaryBenchmark?.differenceFromPortfolioUSD
  const portfolioState = stateFromIssues(portfolio.qualityIssues)

  return (
    <section aria-label="Portföy özeti" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        asOf={asOf}
        secondary={<>{formatSignedMoney(gain, currency)} {returnMetric?.status === "available" ? ` / ${formatPercent(returnMetric.value)}` : ""}</>}
        state={value ? portfolioState : "unavailable"}
        title="Güncel Portföy"
        trend={gain && new Decimal(gain).gte(0) ? "positive" : "negative"}
        value={formatMoney(value, currency)}
      />
      <MetricCard
        asOf={asOf}
        description={currency === "TRY" ? "Tarihsel işlem kurlarıyla net katkı" : `${asOf} itibarıyla`}
        secondary={<>Komisyonlar {formatMoney(portfolio.commissionUSD, "USD")}</>}
        state={contribution ? portfolioState : "unavailable"}
        title="Net Katkı"
        value={formatMoney(contribution, currency)}
      />
      <MetricCard
        asOf={asOf}
        description="Tüm zamanlar net gelir"
        detailLabel="Temettü detaylarını aç"
        onDetail={() => onNavigate("dividends")}
        secondary={<>Yılbaşından bugüne {formatMoney(dividendYtd, currency) ?? "Kullanılamıyor"}</>}
        state={dividendValue ? stateFromIssues(dividends.qualityIssues) : "unavailable"}
        title="Toplam Temettü"
        value={formatMoney(dividendValue, currency)}
      />
      <MetricCard
        asOf={asOf}
        detailLabel="Yöntemi aç"
        onDetail={() => onNavigate("benchmark")}
        secondary={benchmarkDifference ? <>Portföy farkı {formatSignedMoney(benchmarkDifference, currency)}</> : undefined}
        state={!primaryBenchmark || !benchmarkValue ? "unavailable" : stateFromIssues(primaryBenchmark.qualityIssues)}
        title={`${primaryBenchmark?.symbol ?? "Saf"} Saf Alternatif`}
        trend={benchmarkDifference && new Decimal(benchmarkDifference).gte(0) ? "positive" : "negative"}
        value={formatMoney(benchmarkValue, currency)}
      />
    </section>
  )
}
