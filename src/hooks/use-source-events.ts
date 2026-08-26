"use client"

import { useQuery } from "@tanstack/react-query"

import { dashboardQueryKeys, fetchJson } from "@/lib/api/client"
import { sourceEventsSchema } from "@/lib/api/portfolio-contract"

export function useSourceEvents() {
  return useQuery({
    queryKey: dashboardQueryKeys.events,
    queryFn: () => fetchJson("/api/transactions", sourceEventsSchema),
  })
}
