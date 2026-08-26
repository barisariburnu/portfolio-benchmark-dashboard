"use client"

import { useCallback, useState } from "react"

import type { DashboardCurrency } from "@/lib/format-financial"

export type DashboardTab = "overview" | "assets" | "dividends" | "benchmark" | "transactions"

function initialCurrency(): DashboardCurrency {
  if (typeof window === "undefined") return "USD"
  return new URL(window.location.href).searchParams.get("currency") === "TRY" ? "TRY" : "USD"
}

export function useDashboardFilters() {
  const [currency, setCurrencyState] = useState<DashboardCurrency>(initialCurrency)
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview")
  const setCurrency = useCallback((value: DashboardCurrency) => {
    setCurrencyState(value)
    const url = new URL(window.location.href)
    url.searchParams.set("currency", value)
    window.history.replaceState(null, "", url)
  }, [])
  return { currency, setCurrency, activeTab, setActiveTab }
}
