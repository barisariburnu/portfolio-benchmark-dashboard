"use client"

import { useQuery } from "@tanstack/react-query"

import { dashboardQueryKeys, fetchJson } from "@/lib/api/client"
import { dividendSummarySchema } from "@/lib/api/portfolio-contract"

export interface DividendFilters {
  asOf?: string
  from?: string
  to?: string
  symbol?: string
  kind?: "ALL" | "DRIP" | "CASH"
}

function normalizedFilters(filters: DividendFilters) {
  return {
    asOf: filters.asOf?.trim() || undefined,
    from: filters.from?.trim() || undefined,
    to: filters.to?.trim() || undefined,
    symbol: filters.symbol?.trim().toUpperCase() || undefined,
    kind: filters.kind === "DRIP" || filters.kind === "CASH" ? filters.kind : undefined,
  }
}

export function dividendSummaryRequest(filters: DividendFilters = {}) {
  const normalized = normalizedFilters(filters)
  const params = new URLSearchParams()
  if (normalized.asOf) params.set("asOf", normalized.asOf)
  if (normalized.from) params.set("from", normalized.from)
  if (normalized.to) params.set("to", normalized.to)
  if (normalized.symbol) params.set("symbol", normalized.symbol)
  if (normalized.kind) params.set("kind", normalized.kind)
  const query = params.toString()
  return {
    queryKey: dashboardQueryKeys.dividends(normalized),
    url: `/api/dividends${query ? `?${query}` : ""}`,
  }
}

export function useDividendSummary(filters: DividendFilters = {}) {
  const request = dividendSummaryRequest(filters)
  return useQuery({
    queryKey: request.queryKey,
    queryFn: () => fetchJson(request.url, dividendSummarySchema),
    placeholderData: (previous) => previous,
  })
}
