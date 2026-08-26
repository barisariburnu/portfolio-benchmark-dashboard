"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import type { DividendFilters } from "@/hooks/use-dividend-summary"
import type { DividendSummaryDto } from "@/lib/api/portfolio-contract"
import { formatMarketDate, formatMoney, type DashboardCurrency } from "@/lib/format-financial"

function monthLabel(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}-01T00:00:00.000Z`))
}

function breakdownText(key: string, value: string | undefined, currency: DashboardCurrency) {
  return `${key} · ${formatMoney(value, currency) ?? "Kullanılamıyor"}`
}

export function DividendsPanel({
  summary, currency, filters, onFiltersChange,
}: {
  summary: DividendSummaryDto
  currency: DashboardCurrency
  filters?: DividendFilters
  onFiltersChange?: (filters: DividendFilters) => void
}) {
  const lifetime = currency === "USD" ? summary.lifetimeNetUSD : summary.lifetimeNetTRY
  const ytd = currency === "USD" ? summary.yearToDateNetUSD : summary.yearToDateNetTRY
  const monthly = summary.byMonth.map((item) => ({
    month: monthLabel(item.key),
    value: Number(currency === "USD" ? item.netUSD : item.netTRY ?? 0),
  }))
  const chartConfig: ChartConfig = { value: { label: `Net temettü (${currency})`, color: "var(--chart-1)" } }

  return (
    <div className="flex flex-col gap-4">
      {filters && onFiltersChange ? (
        <Card>
          <CardContent className="grid grid-cols-1 gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">Başlangıç
              <Input onChange={(event) => onFiltersChange({ ...filters, from: event.target.value })} type="date" value={filters.from ?? ""} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Bitiş
              <Input onChange={(event) => onFiltersChange({ ...filters, to: event.target.value })} type="date" value={filters.to ?? ""} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Sembol
              <Input autoCapitalize="characters" onChange={(event) => onFiltersChange({ ...filters, symbol: event.target.value })} placeholder="Tümü" value={filters.symbol ?? ""} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">Temettü türü
              <select className="border-input bg-background h-9 rounded-md border px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" onChange={(event) => onFiltersChange({ ...filters, kind: event.target.value as DividendFilters["kind"] })} value={filters.kind ?? "ALL"}>
                <option value="ALL">Tümü</option><option value="DRIP">DRIP</option><option value="CASH">Nakit</option>
              </select>
            </label>
          </CardContent>
        </Card>
      ) : null}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle><h2>Temettü Geliri</h2></CardTitle><CardDescription>Tüm zamanlar · net alınan</CardDescription></CardHeader>
          <CardContent><p className="font-mono text-3xl font-semibold tabular-nums">{formatMoney(lifetime, currency) ?? "Kullanılamıyor"}</p><p className="mt-3 text-sm text-muted-foreground">Yılbaşından bugüne {formatMoney(ytd, currency) ?? "Kullanılamıyor"}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Bilinen Brüt</CardTitle><CardDescription>Yalnızca ayrıntısı kaydedilen gelirler</CardDescription></CardHeader>
          <CardContent><p className="font-mono text-2xl font-semibold tabular-nums">{formatMoney(summary.knownGrossUSD, "USD")}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Bilinen Stopaj</CardTitle><CardDescription>Eksik brüt kayıtlar için tahmin yapılmaz</CardDescription></CardHeader>
          <CardContent><p className="font-mono text-2xl font-semibold tabular-nums">{formatMoney(summary.knownWithholdingUSD, "USD")}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Aylık Net Dağılım</CardTitle><CardDescription>{summary.byMonth.map((item) => `${monthLabel(item.key)} ${formatMoney(currency === "USD" ? item.netUSD : item.netTRY, currency) ?? "kullanılamıyor"}`).join("; ")}</CardDescription></CardHeader>
        <CardContent>
          <ChartContainer className="min-h-56 w-full" config={chartConfig}>
            <BarChart accessibilityLayer data={monthly}><CartesianGrid vertical={false} /><XAxis dataKey="month" tickLine={false} /><YAxis axisLine={false} tickLine={false} /><ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} /></BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Sembole Göre</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">{summary.bySymbol.map((item) => <div className="flex justify-between gap-4 text-sm" key={item.key}><span>{breakdownText(item.key, currency === "USD" ? item.netUSD : item.netTRY, currency)}</span><span className="text-muted-foreground">Net</span></div>)}</CardContent></Card>
        <Card><CardHeader><CardTitle>Türe Göre</CardTitle></CardHeader><CardContent className="flex flex-col gap-3">{summary.byType.map((item) => <div className="flex justify-between gap-4 text-sm" key={item.key}><span>{breakdownText(item.key, currency === "USD" ? item.netUSD : item.netTRY, currency)}</span><span className="text-muted-foreground">{item.key === "DRIP" ? "Yeniden yatırıldı" : "Nakit"}</span></div>)}</CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Temettü Olayları</CardTitle><CardDescription>Tutar, tür, brüt/stopaj ve olay gününe ait tarihsel kur</CardDescription></CardHeader>
        <CardContent>
          <div className="hidden md:block">
            <Table><TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Sembol</TableHead><TableHead>Tür</TableHead><TableHead className="text-right">Brüt</TableHead><TableHead className="text-right">Stopaj</TableHead><TableHead className="text-right">Net</TableHead></TableRow></TableHeader><TableBody>{summary.events.map((event) => <TableRow key={event.id}><TableCell>{formatMarketDate(event.marketDate)}</TableCell><TableCell>{event.symbol}</TableCell><TableCell><Badge variant="outline">{event.kind}</Badge></TableCell><TableCell className="text-right font-mono">{event.grossUSD ? formatMoney(event.grossUSD, "USD") : "Bilinmiyor"}</TableCell><TableCell className="text-right font-mono">{event.withholdingUSD ? formatMoney(event.withholdingUSD, "USD") : "Bilinmiyor"}</TableCell><TableCell className="text-right font-mono">{formatMoney(currency === "USD" ? event.netUSD : event.netTRY, currency) ?? "Kullanılamıyor"}</TableCell></TableRow>)}</TableBody></Table>
          </div>
          <div className="flex flex-col gap-4 md:hidden">{summary.events.map((event) => <article className="flex flex-col gap-2" key={event.id}><div className="flex items-center justify-between gap-3"><strong>{event.symbol}</strong><Badge variant="outline">{event.kind}</Badge></div><p className="font-mono text-lg">{formatMoney(currency === "USD" ? event.netUSD : event.netTRY, currency) ?? "Kullanılamıyor"}</p><p className="text-sm text-muted-foreground">{formatMarketDate(event.marketDate)} · Kur tarihi {event.fxMarketDate ? formatMarketDate(event.fxMarketDate) : "yok"}</p>{!event.grossUSD ? <p className="text-sm text-muted-foreground">Brüt ve stopaj kaydedilmemiş; tutar nettir.</p> : null}<Separator /></article>)}</div>
          {summary.events.some((event) => !event.grossUSD) ? <p className="mt-4 text-sm text-muted-foreground">Brüt ve stopaj kaydedilmemiş; tutar nettir.</p> : null}
        </CardContent>
      </Card>
    </div>
  )
}
