import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { formatMoney, formatPercent, type DashboardCurrency } from "@/lib/format-financial"

export function AssetsPanel({ analysis, currency }: { analysis: PortfolioAnalysisDto; currency: DashboardCurrency }) {
  const positions = analysis.portfolio.positions

  return (
    <Card>
      <CardHeader>
        <CardTitle><h2>Açık Varlıklar</h2></CardTitle>
        <CardDescription>FIFO lotlarından hesaplanan maliyet, güncel değer ve portföy dağılımı</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="hidden md:block">
          <Table>
            <TableHeader><TableRow><TableHead>Sembol</TableHead><TableHead className="text-right">Adet</TableHead><TableHead className="text-right">Ort. maliyet</TableHead><TableHead className="text-right">Değer</TableHead><TableHead className="text-right">Dağılım</TableHead><TableHead className="text-right">Getiri</TableHead></TableRow></TableHeader>
            <TableBody>{positions.map((position) => (
              <TableRow key={position.symbol}>
                <TableCell className="font-semibold">{position.symbol}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{position.quantity}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatMoney(position.averageCostUSD, "USD")}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatMoney(currency === "USD" ? position.valueUSD : position.valueTRY, currency) ?? "Kullanılamıyor"}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatPercent(position.allocation)?.replace(/^\+/, "")}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatPercent(position.simpleReturn)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
        <div className="grid grid-cols-1 gap-3 md:hidden">
          {positions.map((position) => (
            <article className="rounded-lg border p-4" key={position.symbol}>
              <div className="flex items-start justify-between gap-4"><strong>{position.symbol}</strong><span className="font-mono font-semibold tabular-nums">{formatMoney(currency === "USD" ? position.valueUSD : position.valueTRY, currency) ?? "Kullanılamıyor"}</span></div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-muted-foreground">Adet</dt><dd className="font-mono tabular-nums">{position.quantity}</dd></div>
                <div><dt className="text-muted-foreground">Ort. maliyet</dt><dd className="font-mono tabular-nums">{formatMoney(position.averageCostUSD, "USD")}</dd></div>
                <div><dt className="text-muted-foreground">Dağılım</dt><dd className="font-mono tabular-nums">{formatPercent(position.allocation)?.replace(/^\+/, "")}</dd></div>
                <div><dt className="text-muted-foreground">Getiri</dt><dd className="font-mono tabular-nums">{formatPercent(position.simpleReturn)}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
