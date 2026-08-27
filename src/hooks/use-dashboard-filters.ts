"use client"

import { useState } from "react"

export type DashboardTab = "overview" | "assets" | "dividends" | "benchmark" | "transactions"

export function useDashboardFilters() {
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview")
  return { activeTab, setActiveTab }
}
