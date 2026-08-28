import Decimal from "decimal.js"

import { MetricCard, type MetricState } from "./metric-card"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { observationIssueDescription } from "@/lib/api/client"
import { formatMarketDate, formatMoney, formatPercent, formatSignedMoney } from "@/lib/format-financial"

function stateFromIssues(issues: PortfolioAnalysisDto["qualityIssues"]): MetricState {
  if (issues.some((issue) => issue.code === "MISSING_PRICE")) return "partial"
  if (issues.some((issue) => issue.code === "STALE" || issue.code === "FALLBACK_DATE")) return "stale"
  return "fresh"
}

export function KpiGrid({
  analysis,
  onNavigate,
  onRetryBenchmark,
  retryingBenchmark = false,
}: {
  analysis: PortfolioAnalysisDto
  onNavigate: (tab: "dividends" | "benchmark") => void
  onRetryBenchmark?: () => void
  retryingBenchmark?: boolean
}) {
  const { portfolio, dividends } = analysis
  const asOf = formatMarketDate(analysis.asOf)
  const primaryBenchmark = analysis.benchmarks[0]
  const returnMetric = portfolio.simpleReturn
  const gain = portfolio.gainUSD
  const value = portfolio.valueUSD
  const contribution = portfolio.netContributedUSD
  const dividendValue = dividends.lifetimeNetUSD
  const dividendYtd = dividends.yearToDateNetUSD
  const availableBenchmark = primaryBenchmark?.status === "available" ? primaryBenchmark : undefined
  const benchmarkValue = availableBenchmark?.valueUSD
  const benchmarkDifference = availableBenchmark?.differenceFromPortfolioUSD
  const benchmarkIssue = primaryBenchmark?.status === "unavailable"
    ? primaryBenchmark.qualityIssues.map(observationIssueDescription).find(Boolean)
    : undefined
  const portfolioState = stateFromIssues(portfolio.qualityIssues)

  return (
    <section aria-label="Portföy özeti" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        asOf={asOf}
        secondary={<>{formatSignedMoney(gain)} {returnMetric.status === "available" ? ` / ${formatPercent(returnMetric.value)}` : ""}</>}
        state={value ? portfolioState : "unavailable"}
        title="Güncel Portföy"
        trend={gain && new Decimal(gain).gte(0) ? "positive" : "negative"}
        value={formatMoney(value)}
      />
      <MetricCard
        asOf={asOf}
        description={`${asOf} itibarıyla`}
        secondary={<>Komisyonlar {formatMoney(portfolio.commissionUSD)}</>}
        state={contribution ? portfolioState : "unavailable"}
        title="Net Katkı"
        value={formatMoney(contribution)}
      />
      <MetricCard
        asOf={asOf}
        description="Tüm zamanlar net gelir"
        detailLabel="Temettü detaylarını aç"
        onDetail={() => onNavigate("dividends")}
        secondary={<>Yılbaşından bugüne {formatMoney(dividendYtd) ?? "Kullanılamıyor"}</>}
        state={dividendValue ? stateFromIssues(dividends.qualityIssues) : "unavailable"}
        title="Toplam Temettü"
        value={formatMoney(dividendValue)}
      />
      <MetricCard
        asOf={asOf}
        description={benchmarkIssue}
        detailLabel="Yöntemi aç"
        onDetail={() => onNavigate("benchmark")}
        onRetry={primaryBenchmark?.status === "unavailable" ? onRetryBenchmark : undefined}
        retryLabel={primaryBenchmark?.status === "unavailable"
          ? "Benchmark KPI verisini yeniden dene"
          : undefined}
        retrying={retryingBenchmark}
        secondary={benchmarkDifference ? <>Portföy farkı {formatSignedMoney(benchmarkDifference)}</> : undefined}
        state={!primaryBenchmark ? "fresh" : primaryBenchmark.status === "unavailable" ? "unavailable" : stateFromIssues(primaryBenchmark.qualityIssues)}
        title={primaryBenchmark ? `${primaryBenchmark.symbol} Saf Alternatif` : "Benchmark karşılaştırması"}
        trend={benchmarkDifference && new Decimal(benchmarkDifference).gte(0) ? "positive" : "negative"}
        value={!primaryBenchmark ? "Benchmark seçilmedi" : formatMoney(benchmarkValue)}
      />
    </section>
  )
}
