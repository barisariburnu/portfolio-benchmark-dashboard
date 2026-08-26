"use client"

import { useQuery } from "@tanstack/react-query"

import { dashboardQueryKeys, fetchJson } from "@/lib/api/client"
import {
  performanceSeriesSchema,
  portfolioAnalysisSchema,
} from "@/lib/api/portfolio-contract"

export function usePortfolioAnalysis(asOf?: string) {
  const suffix = asOf ? `?asOf=${encodeURIComponent(asOf)}` : ""
  return useQuery({
    queryKey: dashboardQueryKeys.portfolio(asOf),
    queryFn: () => fetchJson(`/api/portfolio${suffix}`, portfolioAnalysisSchema),
  })
}

export function usePortfolioTimeseries(asOf?: string) {
  const suffix = asOf ? `?asOf=${encodeURIComponent(asOf)}` : ""
  return useQuery({
    queryKey: dashboardQueryKeys.timeseries(asOf),
    queryFn: () => fetchJson(`/api/portfolio/timeseries${suffix}`, performanceSeriesSchema),
  })
}
