"use client"

import { useMemo, useState } from "react"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { PerformanceSeriesDto } from "@/lib/api/portfolio-contract"
import { observationIssueDescription } from "@/lib/api/client"
import { formatMarketDate, formatMoney, formatPercent } from "@/lib/format-financial"

type ChartMode = "VALUE" | "RETURN"
export type ChartRange = "ALL" | "YTD" | "1Y" | "6M"

export function filterPointsByRange<T extends { marketDate: string }>(points: readonly T[], range: ChartRange): T[] {
  if (range === "ALL" || points.length === 0) return [...points]

  const latest = new Date(`${points.at(-1)?.marketDate}T00:00:00.000Z`)
  const cutoff = new Date(latest)
  if (range === "YTD") cutoff.setUTCMonth(0, 1)
  if (range === "1Y") cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1)
  if (range === "6M") cutoff.setUTCMonth(cutoff.getUTCMonth() - 6)
  const cutoffDate = cutoff.toISOString().slice(0, 10)
  return points.filter((point) => point.marketDate >= cutoffDate)
}

const markerLabels: Record<PerformanceSeriesDto["markers"][number]["kind"], string> = {
  DEPOSIT: "Katkı", WITHDRAWAL: "Çekim", BUY: "Alım", SELL: "Satış", DRIP: "DRIP", CASH: "Nakit temettü",
}

export function PerformanceExplorer({
  series,
  benchmarkOrder,
  onRetry,
  retrying = false,
}: {
  series: PerformanceSeriesDto
  benchmarkOrder?: readonly string[]
  onRetry?: () => void
  retrying?: boolean
}) {
  const [mode, setMode] = useState<ChartMode>("VALUE")
  const [range, setRange] = useState<ChartRange>("ALL")
  const visiblePoints = useMemo(() => filterPointsByRange(series.points, range), [range, series.points])
  const availableBenchmarks = visiblePoints.at(-1)?.benchmarks ?? {}
  const benchmarkSymbols = benchmarkOrder
    ? benchmarkOrder.filter((symbol) => symbol in availableBenchmarks)
    : Object.keys(availableBenchmarks)
  const benchmarkIssueDescriptions = [...new Set(visiblePoints.flatMap((point) => (
    benchmarkSymbols.flatMap((symbol) => {
      const value = point.benchmarks[symbol]
      if (value?.status !== "unavailable") return []
      return value.qualityIssues.flatMap((issue) => observationIssueDescription(issue) ?? [])
    })
  )))]
  const chartData = useMemo(() => visiblePoints.map((point) => {
    const row: Record<string, string | number | null> = { marketDate: point.marketDate }
    if (point.portfolio.status === "available") {
      const value = mode === "VALUE" ? point.portfolio.valueUSD : point.portfolio.simpleReturn
      row.portfolio = Number(value)
    } else row.portfolio = null
    for (const symbol of benchmarkSymbols) {
      const benchmark = point.benchmarks[symbol]
      if (benchmark?.status !== "available") { row[symbol] = null; continue }
      const value = mode === "VALUE" ? benchmark.valueUSD : benchmark.simpleReturn
      row[symbol] = Number(value)
    }
    return row
  }), [benchmarkSymbols, mode, visiblePoints])
  const config: ChartConfig = {
    portfolio: { label: "Portföy", color: "var(--success)" },
    ...Object.fromEntries(benchmarkSymbols.map((symbol, index) => [symbol, {
      label: `${symbol} (Saf Alternatif)`, color: `var(--chart-${Math.min(index + 3, 5)})`,
    }])),
  }
  const last = visiblePoints.at(-1)
  const firstVisibleDate = visiblePoints[0]?.marketDate
  const visibleMarkers = firstVisibleDate
    ? series.markers.filter((marker) => marker.marketDate >= firstVisibleDate)
    : []
  const portfolioLast = last?.portfolio.status === "available" ? last.portfolio : undefined
  const portfolioSummaryValue = mode === "VALUE"
    ? formatMoney(portfolioLast?.valueUSD)
    : formatPercent(portfolioLast?.simpleReturn)

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="gap-4 px-5 lg:grid lg:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-1.5">
          <CardTitle><h2>Portföy ve Saf Alternatifler</h2></CardTitle>
          <CardDescription>Kayıtlı piyasa gözlemleri · saf alternatifler düzeltilmiş kapanış kullanır.</CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <ToggleGroup aria-label="Grafik ölçüsü" onValueChange={(value) => value && setMode(value as ChartMode)} type="single" value={mode} variant="outline">
            <ToggleGroupItem aria-label="Değer" value="VALUE">Değer</ToggleGroupItem>
            <ToggleGroupItem aria-label="Getiri" value="RETURN">Getiri</ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup aria-label="Tarih aralığı" onValueChange={(value) => value && setRange(value as ChartRange)} type="single" value={range} variant="outline">
            <ToggleGroupItem value="6M">6A</ToggleGroupItem><ToggleGroupItem value="1Y">1Y</ToggleGroupItem><ToggleGroupItem value="YTD">YBB</ToggleGroupItem><ToggleGroupItem value="ALL">Tümü</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-5">
        {benchmarkIssueDescriptions.length > 0 ? (
          <Alert role="status">
            <AlertTitle>Benchmark verisi kullanılamıyor</AlertTitle>
            <AlertDescription>
              <p>{benchmarkIssueDescriptions.join(" ")}</p>
              {onRetry ? (
                <Button
                  aria-busy={retrying || undefined}
                  aria-label="Performans verisini yeniden dene"
                  className="mt-3 w-fit"
                  disabled={retrying}
                  onClick={onRetry}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {retrying ? "Yeniden deneniyor..." : "Yeniden Dene"}
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        <p className="sr-only">Grafik serileri: {["Portföy", ...benchmarkSymbols].join(", ")}.</p>
        <ChartContainer className="h-[220px] w-full min-h-0 aspect-auto sm:h-[200px]" config={config}>
          <LineChart accessibilityLayer data={chartData} margin={{ left: 4, right: 20, top: 12, bottom: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis axisLine={false} dataKey="marketDate" minTickGap={32} tickFormatter={(value) => String(value).slice(5)} tickLine={false} />
            <YAxis axisLine={false} tickLine={false} width={64} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Line connectNulls={false} dataKey="portfolio" dot={false} isAnimationActive={false} stroke="var(--color-portfolio)" strokeWidth={2.5} type="monotone" />
            {benchmarkSymbols.map((symbol) => <Line connectNulls={false} dataKey={symbol} dot={false} isAnimationActive={false} key={symbol} stroke={`var(--color-${symbol})`} strokeWidth={1.75} type="monotone" />)}
          </LineChart>
        </ChartContainer>
        <div aria-live="polite" className="flex flex-col gap-1 text-xs text-muted-foreground">
          <p>Portföy son {mode === "VALUE" ? "değeri" : "getirisi"}: {portfolioSummaryValue ?? "Kullanılamıyor"}.</p>
          {visibleMarkers.length > 0 ? (
            <p className="truncate" title={visibleMarkers.map((marker) => `${formatMarketDate(marker.marketDate)} · ${markerLabels[marker.kind]}${marker.symbol ? ` (${marker.symbol})` : ""}`).join("; ")}>Olaylar: {visibleMarkers.map((marker) => `${formatMarketDate(marker.marketDate)} · ${markerLabels[marker.kind]}${marker.symbol ? ` (${marker.symbol})` : ""}`).join("; ")}.</p>
          ) : <p>Seçili aralıkta olay işareti yok.</p>}
        </div>
      </CardContent>
    </Card>
  )
}
