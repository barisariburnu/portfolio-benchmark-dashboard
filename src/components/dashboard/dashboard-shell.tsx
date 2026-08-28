"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { useQueryClient } from "@tanstack/react-query"

import { AssetsPanel } from "./assets-panel"
import { BenchmarksPanel } from "./benchmarks-panel"
import { DashboardHeader } from "./dashboard-header"
import { DashboardSkeleton } from "./dashboard-skeleton"
import { DataRegionState } from "./data-region-state"
import { DividendsPanel } from "./dividends-panel"
import { KpiGrid } from "./kpi-grid"
import { OverviewPanel } from "./overview-panel"
import { TransactionsPanel } from "./transactions-panel"
import { EventDialog } from "@/components/events/event-dialog"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiErrorDescription, dashboardQueryKeys } from "@/lib/api/client"
import { useDashboardFilters, type DashboardTab } from "@/hooks/use-dashboard-filters"
import { useDividendSummary, type DividendFilters } from "@/hooks/use-dividend-summary"
import { usePortfolioAnalysis, usePortfolioTimeseries } from "@/hooks/use-portfolio-analysis"
import { useSourceEvents } from "@/hooks/use-source-events"

const PerformanceExplorer = dynamic(
  () => import("./performance-explorer").then((module) => module.PerformanceExplorer),
  { ssr: false, loading: () => <Card><CardHeader><Skeleton className="h-6 w-64" /></CardHeader><CardContent><Skeleton className="h-72 w-full" /></CardContent></Card> },
)

const tabLabels: Record<DashboardTab, string> = {
  overview: "Özet", assets: "Varlıklar", dividends: "Temettüler", benchmark: "Benchmark", transactions: "İşlemler",
}

export function DashboardShell() {
  const filters = useDashboardFilters()
  const portfolioQuery = usePortfolioAnalysis()
  const seriesQuery = usePortfolioTimeseries()
  const [dividendFilters, setDividendFilters] = useState<DividendFilters>({ kind: "ALL" })
  const [eventDialogOpen, setEventDialogOpen] = useState(false)
  const dividendQuery = useDividendSummary({ ...dividendFilters, asOf: portfolioQuery.data?.asOf })
  const eventsQuery = useSourceEvents()
  const queryClient = useQueryClient()
  const refreshing = portfolioQuery.isFetching || seriesQuery.isFetching || dividendQuery.isFetching || eventsQuery.isFetching

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.benchmarks }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.portfolio() }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.timeseries() }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.dividendsRoot }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.events }),
    ])
  }

  if (portfolioQuery.isLoading && !portfolioQuery.data) return <DashboardSkeleton />
  if (!portfolioQuery.data) {
    return <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-4"><DataRegionState description={apiErrorDescription(portfolioQuery.error)} onRetry={() => { void portfolioQuery.refetch() }} retrying={portfolioQuery.isFetching} state="error" /></main>
  }
  const analysis = portfolioQuery.data
  const hasDividendFilters = Boolean(dividendFilters.from || dividendFilters.to || dividendFilters.symbol || (dividendFilters.kind && dividendFilters.kind !== "ALL"))
  const dividendSummary = dividendQuery.data ?? (hasDividendFilters ? undefined : analysis.dividends)
  const hasActivity = analysis.portfolio.depositsUSD !== "0" || analysis.portfolio.positions.length > 0 || analysis.dividends.lifetimeNetUSD !== "0"

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <DashboardHeader
        asOf={analysis.asOf}
        onAdd={() => setEventDialogOpen(true)}
        onRefresh={refresh}
        refreshing={refreshing}
      />
      {portfolioQuery.isError
        ? <DataRegionState description={apiErrorDescription(portfolioQuery.error)} onRetry={() => { void portfolioQuery.refetch() }} retrying={portfolioQuery.isFetching} state="error" />
        : null}
      {!hasActivity ? (
        <DataRegionState description="İlk USD katkınızı ve bağlı alımınızı İşlem Ekle akışından kaydedin." state="empty" />
      ) : (
        <>
          <KpiGrid
            analysis={analysis}
            onNavigate={filters.setActiveTab}
            onRetryBenchmark={() => { void portfolioQuery.refetch() }}
            retryingBenchmark={portfolioQuery.isFetching}
          />
          {seriesQuery.isLoading ? <Card><CardContent className="pt-6"><Skeleton className="h-72 w-full" /></CardContent></Card>
            : seriesQuery.data ? (
              <PerformanceExplorer
                benchmarkOrder={analysis.benchmarks.map((benchmark) => benchmark.symbol)}
                onRetry={() => { void seriesQuery.refetch() }}
                retrying={seriesQuery.isFetching}
                series={seriesQuery.data}
              />
            )
              : <DataRegionState description={seriesQuery.error instanceof Error ? seriesQuery.error.message : undefined} onRetry={() => { void seriesQuery.refetch() }} retrying={seriesQuery.isFetching} state="partial" />}
          <Tabs onValueChange={(value) => filters.setActiveTab(value as DashboardTab)} value={filters.activeTab}>
            <TabsList aria-label="Portföy detayları" className="grid h-auto w-full grid-cols-2 sm:grid-cols-5">
              {(Object.keys(tabLabels) as DashboardTab[]).map((tab) => <TabsTrigger key={tab} value={tab}>{tabLabels[tab]}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="overview"><OverviewPanel analysis={analysis} /></TabsContent>
            <TabsContent value="assets"><AssetsPanel analysis={analysis} /></TabsContent>
            <TabsContent value="dividends">{dividendSummary
              ? <DividendsPanel filters={dividendFilters} onFiltersChange={setDividendFilters} summary={dividendSummary} />
              : <DataRegionState description={dividendQuery.error instanceof Error ? dividendQuery.error.message : "Temettü filtresi uygulanıyor."} state={dividendQuery.isError ? "error" : "loading"} />}
            </TabsContent>
            <TabsContent value="benchmark">
              <BenchmarksPanel
                analysis={analysis}
                onRetry={() => { void portfolioQuery.refetch() }}
                retrying={portfolioQuery.isFetching}
              />
            </TabsContent>
            <TabsContent value="transactions">{eventsQuery.data
              ? <TransactionsPanel events={eventsQuery.data} />
              : <DataRegionState description={eventsQuery.error instanceof Error ? eventsQuery.error.message : "İşlem geçmişi yükleniyor."} state={eventsQuery.isError ? "error" : "loading"} />}
            </TabsContent>
          </Tabs>
        </>
      )}
      <EventDialog analysis={analysis} onOpenChange={setEventDialogOpen} open={eventDialogOpen} />
    </main>
  )
}
