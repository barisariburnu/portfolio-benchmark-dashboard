"use client"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { DashboardCurrency } from "@/lib/format-financial"

export function CurrencyToggle({ value, onChange }: { value: DashboardCurrency; onChange: (value: DashboardCurrency) => void }) {
  return (
    <ToggleGroup aria-label="Görüntüleme para birimi" onValueChange={(next) => next && onChange(next as DashboardCurrency)} type="single" value={value} variant="outline">
      <ToggleGroupItem aria-label="Amerikan doları" value="USD">USD</ToggleGroupItem>
      <ToggleGroupItem aria-label="Türk lirası" value="TRY">TRY</ToggleGroupItem>
    </ToggleGroup>
  )
}
