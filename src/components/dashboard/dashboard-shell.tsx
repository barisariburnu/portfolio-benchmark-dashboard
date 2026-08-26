"use client"

import dynamic from "next/dynamic"
import { useQueryClient } from "@tanstack/react-query"
import { ListPlusIcon } from "lucide-react"

import { DashboardHeader } from "./dashboard-header"
import { DashboardSkeleton } from "./dashboard-skeleton"
import { DataRegionState } from "./data-region-state"
import { KpiGrid } from "./kpi-grid"
import { OverviewPanel } from "./overview-panel"
import { QualityAlert } from "./quality-alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { dashboardQueryKeys } from "@/lib/api/client"
import { useDashboardFilters, type DashboardTab } from "@/hooks/use-dashboard-filters"
import { usePortfolioAnalysis, usePortfolioTimeseries } from "@/hooks/use-portfolio-analysis"

const PerformanceExplorer = dynamic(
  () => import("./performance-explorer").then((module) => module.PerformanceExplorer),
  { ssr: false, loading: () => <Card><CardHeader><Skeleton className="h-6 w-64" /></CardHeader><CardContent><Skeleton className="h-72 w-full" /></CardContent></Card> },
)

const tabLabels: Record<DashboardTab, string> = {
  overview: "Özet", assets: "Varlıklar", dividends: "Temettüler", benchmark: "Benchmark", transactions: "İşlemler",
}

function DeferredPanel({ title, description }: { title: string; description: string }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent><DataRegionState description="Bu görünüm güvenilir API değerleriyle hazırlanıyor." state="empty" /></CardContent></Card>
}

export function DashboardShell() {
  const filters = useDashboardFilters()
  const portfolioQuery = usePortfolioAnalysis()
  const seriesQuery = usePortfolioTimeseries()
  const queryClient = useQueryClient()
  const refreshing = portfolioQuery.isFetching || seriesQuery.isFetching

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.portfolio() }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.timeseries() }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.dividends() }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.events }),
    ])
  }

  if (portfolioQuery.isLoading) return <DashboardSkeleton />
  if (portfolioQuery.isError || !portfolioQuery.data) {
    return <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4"><DataRegionState description={portfolioQuery.error instanceof Error ? portfolioQuery.error.message : undefined} state="error" /></main>
  }
  const analysis = portfolioQuery.data
  const hasActivity = analysis.portfolio.depositsUSD !== "0" || analysis.portfolio.positions.length > 0 || analysis.dividends.lifetimeNetUSD !== "0"

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <DashboardHeader
        currency={filters.currency}
        onAdd={() => filters.setActiveTab("transactions")}
        onCurrencyChange={filters.setCurrency}
        onRefresh={refresh}
        refreshing={refreshing}
      />
      {!hasActivity ? (
        <DataRegionState description="İlk USD katkınızı ve bağlı alımınızı İşlem Ekle akışından kaydedin." state="empty" />
      ) : (
        <>
          <KpiGrid analysis={analysis} currency={filters.currency} onNavigate={filters.setActiveTab} />
          <QualityAlert issues={analysis.qualityIssues} />
          {seriesQuery.isLoading ? <Card><CardContent className="pt-6"><Skeleton className="h-72 w-full" /></CardContent></Card>
            : seriesQuery.data ? <PerformanceExplorer currency={filters.currency} series={seriesQuery.data} />
              : <DataRegionState description={seriesQuery.error instanceof Error ? seriesQuery.error.message : undefined} state="partial" />}
          <Tabs onValueChange={(value) => filters.setActiveTab(value as DashboardTab)} value={filters.activeTab}>
            <TabsList aria-label="Portföy detayları" className="grid h-auto w-full grid-cols-2 sm:grid-cols-5">
              {(Object.keys(tabLabels) as DashboardTab[]).map((tab) => <TabsTrigger key={tab} value={tab}>{tabLabels[tab]}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="overview"><OverviewPanel analysis={analysis} currency={filters.currency} /></TabsContent>
            <TabsContent value="assets"><DeferredPanel description="Açık lot, ortalama maliyet ve dağılım." title="Varlıklar" /></TabsContent>
            <TabsContent value="dividends"><DeferredPanel description="Net gelir, stopaj, sembol ve tür kırılımları." title="Temettüler" /></TabsContent>
            <TabsContent value="benchmark"><DeferredPanel description="Saf alternatif getirileri ve yöntem detayları." title="Benchmark" /></TabsContent>
            <TabsContent value="transactions"><Card><CardHeader><CardTitle>İşlemler</CardTitle><CardDescription>USD katkı, alım, satış, temettü ve çekim kayıtları.</CardDescription></CardHeader><CardContent><div className="flex items-center gap-2 text-sm text-muted-foreground"><ListPlusIcon className="size-4" />Yeni kayıt formu bu panelde açılacak.</div></CardContent></Card></TabsContent>
          </Tabs>
        </>
      )}
    </main>
  )
}
