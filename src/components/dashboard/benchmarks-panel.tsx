import { ScaleIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { formatMoney, formatPercent, formatSignedMoney, type DashboardCurrency } from "@/lib/format-financial"

function returnText(metric: PortfolioAnalysisDto["benchmarks"][number]["simpleReturn"]) {
  return metric.status === "available" ? formatPercent(metric.value) : "Kullanılamıyor"
}

export function BenchmarksPanel({ analysis, currency }: { analysis: PortfolioAnalysisDto; currency: DashboardCurrency }) {
  return (
    <div className="flex flex-col gap-4">
      <Alert>
        <ScaleIcon />
        <AlertTitle>Saf alternatif yöntemi</AlertTitle>
        <AlertDescription>Dış USD katkıları aynı tarihte alternatife yönlendirilir. Gerçek satışlar ve temettüler kopyalanmaz; alternatifin kendi dağıtımları Düzeltilmiş kapanış fiyatıyla toplam getiriye dahildir ve sentetik DRIP komisyonu uygulanmaz.</AlertDescription>
      </Alert>
      <Card>
        <CardHeader><CardTitle><h2>Saf Alternatifler</h2></CardTitle><CardDescription>Portföy ile aynı dış nakit akışlarının bağımsız toplam-getiri karşılığı</CardDescription></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Alternatif</TableHead><TableHead className="text-right">Yatırılan</TableHead><TableHead className="text-right">Güncel değer</TableHead><TableHead className="text-right">Basit getiri</TableHead><TableHead className="text-right">XIRR</TableHead><TableHead className="text-right">TWR</TableHead><TableHead className="text-right">Portföy farkı</TableHead></TableRow></TableHeader>
            <TableBody>{analysis.benchmarks.map((benchmark) => {
              const value = currency === "USD" ? benchmark.valueUSD : benchmark.valueTRY
              const difference = currency === "USD" ? benchmark.differenceFromPortfolioUSD : benchmark.differenceFromPortfolioTRY
              return (
                <TableRow key={benchmark.symbol}>
                  <TableCell><div className="flex items-center gap-2"><strong>{benchmark.symbol}</strong><Badge variant="outline">Saf</Badge></div><span className="text-sm text-muted-foreground">{benchmark.displayName}</span></TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{formatMoney(benchmark.netContributedUSD, "USD")}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{formatMoney(value, currency) ?? "Kullanılamıyor"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{returnText(benchmark.simpleReturn)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{returnText(benchmark.xirr)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{returnText(benchmark.twr)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{formatSignedMoney(difference, currency) ?? "Kullanılamıyor"}</TableCell>
                </TableRow>
              )
            })}</TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
