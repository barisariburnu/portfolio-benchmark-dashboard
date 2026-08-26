"use client"

import { useMemo, useState } from "react"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { PerformanceSeriesDto } from "@/lib/api/portfolio-contract"
import { formatMarketDate, formatMoney, formatPercent, type DashboardCurrency } from "@/lib/format-financial"

type ChartMode = "VALUE" | "RETURN"
type ChartRange = "ALL" | "YTD" | "1Y" | "6M"

const markerLabels: Record<PerformanceSeriesDto["markers"][number]["kind"], string> = {
  DEPOSIT: "Katkı", WITHDRAWAL: "Çekim", BUY: "Alım", SELL: "Satış", DRIP: "DRIP", CASH: "Nakit temettü",
}

export function PerformanceExplorer({ series, currency }: { series: PerformanceSeriesDto; currency: DashboardCurrency }) {
  const [mode, setMode] = useState<ChartMode>("VALUE")
  const [range, setRange] = useState<ChartRange>("ALL")
  const benchmarkSymbols = Object.keys(series.points.at(-1)?.benchmarks ?? {})
  const chartData = useMemo(() => series.points.map((point) => {
    const row: Record<string, string | number | null> = { marketDate: point.marketDate }
    if (point.portfolio.status === "available") {
      const value = mode === "VALUE"
        ? (currency === "TRY" ? point.portfolio.valueTRY : point.portfolio.valueUSD)
        : (currency === "TRY" ? point.portfolio.simpleReturnTRY : point.portfolio.simpleReturn)
      row.portfolio = value === undefined ? null : Number(value)
    } else row.portfolio = null
    for (const symbol of benchmarkSymbols) {
      const benchmark = point.benchmarks[symbol]
      if (benchmark?.status !== "available") { row[symbol] = null; continue }
      const value = mode === "VALUE"
        ? (currency === "TRY" ? benchmark.valueTRY : benchmark.valueUSD)
        : (currency === "TRY" ? benchmark.simpleReturnTRY : benchmark.simpleReturn)
      row[symbol] = value === undefined ? null : Number(value)
    }
    return row
  }), [benchmarkSymbols, currency, mode, series.points])
  const config: ChartConfig = {
    portfolio: { label: "Portföy", color: "var(--chart-1)" },
    ...Object.fromEntries(benchmarkSymbols.map((symbol, index) => [symbol, {
      label: `${symbol} (Saf Alternatif)`, color: `var(--chart-${Math.min(index + 2, 5)})`,
    }])),
  }
  const last = series.points.at(-1)
  const portfolioLast = last?.portfolio.status === "available" ? last.portfolio : undefined
  const portfolioSummaryValue = mode === "VALUE"
    ? formatMoney(currency === "TRY" ? portfolioLast?.valueTRY : portfolioLast?.valueUSD, currency)
    : formatPercent(currency === "TRY" ? portfolioLast?.simpleReturnTRY : portfolioLast?.simpleReturn)

  return (
    <Card>
      <CardHeader className="gap-4 lg:grid lg:grid-cols-[1fr_auto]">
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
      <CardContent className="flex flex-col gap-5">
        <ChartContainer className="min-h-64 w-full" config={config}>
          <LineChart accessibilityLayer data={chartData} margin={{ left: 4, right: 20, top: 12, bottom: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis axisLine={false} dataKey="marketDate" minTickGap={32} tickFormatter={(value) => String(value).slice(5)} tickLine={false} />
            <YAxis axisLine={false} tickLine={false} width={64} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Line connectNulls={false} dataKey="portfolio" dot={false} stroke="var(--color-portfolio)" strokeWidth={2.5} type="monotone" />
            {benchmarkSymbols.map((symbol) => <Line connectNulls={false} dataKey={symbol} dot={false} key={symbol} stroke={`var(--color-${symbol})`} strokeWidth={1.75} type="monotone" />)}
          </LineChart>
        </ChartContainer>
        <div aria-live="polite" className="flex flex-col gap-2 text-sm text-muted-foreground">
          <p>Portföy son {mode === "VALUE" ? "değeri" : "getirisi"}: {portfolioSummaryValue ?? "Kullanılamıyor"}.</p>
          {mode === "RETURN" && currency === "TRY" ? benchmarkSymbols.filter((symbol) => {
            const item = last?.benchmarks[symbol]
            return item?.status !== "available" || item.simpleReturnTRY === undefined
          }).map((symbol) => <p key={symbol}>{symbol} TRY getirisi kullanılamıyor; USD getirisi yerine gösterilmedi.</p>) : null}
          {series.markers.length > 0 ? (
            <p>Olaylar: {series.markers.map((marker) => `${formatMarketDate(marker.marketDate)} · ${markerLabels[marker.kind]}${marker.symbol ? ` (${marker.symbol})` : ""}`).join("; ")}.</p>
          ) : <p>Seçili aralıkta olay işareti yok.</p>}
        </div>
      </CardContent>
    </Card>
  )
}
