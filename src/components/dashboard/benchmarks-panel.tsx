"use client"

import { useState } from "react"
import { ScaleIcon, Settings2Icon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { observationIssueDescription } from "@/lib/api/client"
import { formatMoney, formatPercent, formatSignedMoney } from "@/lib/format-financial"
import { BenchmarkManager } from "./benchmark-manager"

type AvailableBenchmark = Extract<PortfolioAnalysisDto["benchmarks"][number], { status: "available" }>

function returnText(metric: AvailableBenchmark["simpleReturn"]) {
  return metric.status === "available" ? formatPercent(metric.value) : "Kullanılamıyor"
}

export function BenchmarksPanel({
  analysis,
  onRetry,
  retrying = false,
}: {
  analysis: PortfolioAnalysisDto
  onRetry?: () => void
  retrying?: boolean
}) {
  const [managerOpen, setManagerOpen] = useState(false)
  const hasUnavailableBenchmark = analysis.benchmarks.some((benchmark) => (
    benchmark.status === "unavailable"
  ))

  return (
    <div className="flex flex-col gap-4">
      <Alert>
        <ScaleIcon />
        <AlertTitle>Saf alternatif yöntemi</AlertTitle>
        <AlertDescription>Dış USD katkıları aynı tarihte alternatife yönlendirilir. Gerçek satışlar ve temettüler kopyalanmaz; alternatifin kendi dağıtımları Düzeltilmiş kapanış fiyatıyla toplam getiriye dahildir ve sentetik DRIP komisyonu uygulanmaz.</AlertDescription>
      </Alert>
      <Card>
        <CardHeader>
          <CardTitle><h2>Saf Alternatifler</h2></CardTitle>
          <CardDescription>Portföy ile aynı dış nakit akışlarının bağımsız toplam-getiri karşılığı</CardDescription>
          <CardAction>
            <Button onClick={() => setManagerOpen(true)} size="sm" variant="outline">
              <Settings2Icon /> Benchmarkları Yönet
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {hasUnavailableBenchmark && onRetry ? (
            <Button
              aria-busy={retrying || undefined}
              aria-label="Benchmark tablosu verisini yeniden dene"
              className="mb-3"
              disabled={retrying}
              onClick={onRetry}
              size="sm"
              type="button"
              variant="outline"
            >
              {retrying ? "Yeniden deneniyor..." : "Yeniden Dene"}
            </Button>
          ) : null}
          {analysis.benchmarks.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon"><ScaleIcon /></EmptyMedia>
                <EmptyTitle>Benchmark seçilmedi</EmptyTitle>
                <EmptyDescription>Benchmark karşılaştırması isteğe bağlıdır.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : <Table>
            <TableHeader><TableRow><TableHead>Alternatif</TableHead><TableHead className="text-right">Yatırılan</TableHead><TableHead className="text-right">Güncel değer</TableHead><TableHead className="text-right">Basit getiri</TableHead><TableHead className="text-right">XIRR</TableHead><TableHead className="text-right">TWR</TableHead><TableHead className="text-right">Portföy farkı</TableHead></TableRow></TableHeader>
            <TableBody>{analysis.benchmarks.map((benchmark) => (
                <TableRow key={benchmark.id}>
                  <TableCell><div className="flex items-center gap-2"><strong>{benchmark.symbol}</strong><Badge variant="outline">Saf</Badge></div><span className="text-sm text-muted-foreground">{benchmark.displayName}</span></TableCell>
                  {benchmark.status === "available" ? (
                    <>
                      <TableCell className="text-right font-mono tabular-nums">{formatMoney(benchmark.netContributedUSD)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatMoney(benchmark.valueUSD) ?? "Kullanılamıyor"}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{returnText(benchmark.simpleReturn)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{returnText(benchmark.xirr)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{returnText(benchmark.twr)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatSignedMoney(benchmark.differenceFromPortfolioUSD) ?? "Kullanılamıyor"}</TableCell>
                    </>
                  ) : (
                    <TableCell className="text-sm text-muted-foreground" colSpan={6}>
                      {benchmark.qualityIssues
                        .map(observationIssueDescription)
                        .filter((description): description is string => Boolean(description))
                        .join(" ") || "Benchmark verisi kullanılamıyor."}
                    </TableCell>
                  )}
                </TableRow>
            ))}</TableBody>
          </Table>}
        </CardContent>
      </Card>
      {managerOpen ? (
        <BenchmarkManager onOpenChange={setManagerOpen} open={managerOpen} />
      ) : null}
    </div>
  )
}
