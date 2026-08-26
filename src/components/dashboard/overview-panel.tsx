import { ScaleIcon } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { formatMoney, type DashboardCurrency } from "@/lib/format-financial"

export function OverviewPanel({ analysis, currency }: { analysis: PortfolioAnalysisDto; currency: DashboardCurrency }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Açık Pozisyonlar</CardTitle><CardDescription>FIFO lotlarından kalan miktarlar ve kayıtlı kapanış değeri</CardDescription></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Sembol</TableHead><TableHead className="text-right">Adet</TableHead><TableHead className="text-right">Değer</TableHead></TableRow></TableHeader>
            <TableBody>{analysis.portfolio.positions.map((position) => (
              <TableRow key={position.symbol}><TableCell className="font-medium">{position.symbol}</TableCell><TableCell className="text-right font-mono tabular-nums">{position.quantity}</TableCell><TableCell className="text-right font-mono tabular-nums">{formatMoney(currency === "USD" ? position.valueUSD : position.valueTRY, currency) ?? "Kullanılamıyor"}</TableCell></TableRow>
            ))}</TableBody>
          </Table>
        </CardContent>
      </Card>
      <Alert>
        <ScaleIcon />
        <AlertTitle>Saf alternatif metodolojisi</AlertTitle>
        <AlertDescription className="flex flex-col gap-3">
          <p>Her dış USD katkısı aynı tarihte alternatif araca yönlendirilir. Gerçek portföyün satışları, nakit temettüleri ve DRIP işlemleri alternatife kopyalanmaz.</p>
          <p>Alternatif aracın kendi dağıtımları düzeltilmiş kapanış fiyatında toplam getiri olarak yer alır; sentetik DRIP komisyonu uygulanmaz.</p>
        </AlertDescription>
      </Alert>
    </div>
  )
}
