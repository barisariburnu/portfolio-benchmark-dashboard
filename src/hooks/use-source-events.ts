"use client"

import { useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { dashboardQueryKeys, fetchJson } from "@/lib/api/client"
import { parseSourceEvents, type SourceEventDto } from "@/lib/api/portfolio-contract"

const sourceEventsSchema = z.custom<SourceEventDto[]>((value) => {
  try { parseSourceEvents(value); return true } catch { return false }
}).transform((value) => parseSourceEvents(value))

export function useSourceEvents() {
  return useQuery({
    queryKey: dashboardQueryKeys.events,
    queryFn: () => fetchJson("/api/transactions", sourceEventsSchema),
  })
}
