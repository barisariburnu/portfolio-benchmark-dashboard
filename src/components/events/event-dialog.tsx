"use client"

import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Field, FieldLabel } from "@/components/ui/field"
import { useIsMobile } from "@/hooks/use-mobile"
import type { PortfolioAnalysisDto } from "@/lib/api/portfolio-contract"
import { dashboardQueryKeys } from "@/lib/api/client"
import { DividendForm } from "./dividend-form"
import { InvestmentForm } from "./investment-form"
import { SaleForm } from "./sale-form"
import type { SubmitEvent } from "./event-form-utils"
import { WithdrawalForm } from "./withdrawal-form"

type EventType = "investment" | "dividend" | "sale" | "withdrawal"

export function EventDialog({ analysis, open, onOpenChange, submitEvent }: { analysis: PortfolioAnalysisDto; open: boolean; onOpenChange: (open: boolean) => void; submitEvent?: SubmitEvent }) {
  const [eventType, setEventType] = useState<EventType>("investment")
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const symbols = [...new Set(analysis.portfolio.positions.map((position) => position.symbol))]

  async function success() {
    const invalidations = [
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.portfolioRoot }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.timeseriesRoot }),
      queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.events }),
    ]
    if (eventType === "dividend") invalidations.push(queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.dividendsRoot }))
    await Promise.all(invalidations)
    toast.success("İşlem kaydedildi.")
    onOpenChange(false)
  }

  const body = <div className="overflow-y-auto px-1 pb-2">
    <Field className="mb-6"><FieldLabel htmlFor="event-type">İşlem türü</FieldLabel><select className="border-input bg-background h-9 rounded-md border px-3 text-sm" id="event-type" onChange={(event) => setEventType(event.target.value as EventType)} value={eventType}><option value="investment">USD katkı + alım</option><option value="dividend">Temettü</option><option value="sale">Satış</option><option value="withdrawal">Nakit çekim</option></select></Field>
    {eventType === "investment" ? <InvestmentForm onSuccess={success} submitEvent={submitEvent} /> : null}
    {eventType === "dividend" ? <DividendForm onSuccess={success} submitEvent={submitEvent} symbols={symbols} /> : null}
    {eventType === "sale" ? <SaleForm onSuccess={success} positions={analysis.portfolio.positions} submitEvent={submitEvent} /> : null}
    {eventType === "withdrawal" ? <WithdrawalForm availableCashUSD={analysis.portfolio.cashUSD} onSuccess={success} submitEvent={submitEvent} /> : null}
  </div>

  if (isMobile) return <Drawer onOpenChange={onOpenChange} open={open}><DrawerContent><DrawerHeader><DrawerTitle>Yeni İşlem</DrawerTitle><DrawerDescription>USD katkı, temettü, satış veya nakit çekim kaydedin.</DrawerDescription></DrawerHeader><div className="overflow-y-auto px-4 pb-6">{body}</div></DrawerContent></Drawer>
  return <Dialog onOpenChange={onOpenChange} open={open}><DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-2xl"><DialogHeader><DialogTitle>Yeni İşlem</DialogTitle><DialogDescription>USD katkı, temettü, satış veya nakit çekim kaydedin.</DialogDescription></DialogHeader>{body}</DialogContent></Dialog>
}
