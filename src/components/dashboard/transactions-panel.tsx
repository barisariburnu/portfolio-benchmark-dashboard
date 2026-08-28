"use client"

import { useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { dashboardQueryKeys } from "@/lib/api/client"
import type { SourceEventDto } from "@/lib/api/portfolio-contract"
import { formatMarketDate, formatMoney } from "@/lib/format-financial"

type ReverseEvent = (id: string, reason: string) => Promise<unknown>

async function reverseSourceEvent(id: string, reason: string) {
  const response = await fetch(`/api/transactions/${encodeURIComponent(id)}`, { method: "DELETE", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason }) })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload && typeof payload === "object" && "error" in payload ? String(payload.error) : "İşlem iptal edilemedi.")
  return payload
}

function eventLabel(event: SourceEventDto) {
  if (event.eventType === "CAPITAL_FLOW") return event.kind === "DEPOSIT" ? "USD katkı" : "Nakit çekim"
  if (event.eventType === "DIVIDEND") return event.kind === "DRIP" ? "DRIP temettü" : "Nakit temettü"
  return event.kind === "BUY" ? "Alım" : "Satış"
}

function eventSymbol(event: SourceEventDto) { return event.eventType === "CAPITAL_FLOW" ? "USD" : event.symbol }
function eventAmount(event: SourceEventDto) {
  if (event.eventType === "CAPITAL_FLOW") return formatMoney(event.amountUSD)
  if (event.eventType === "DIVIDEND") return formatMoney(event.netUSD)
  return `${event.quantity} × ${formatMoney(event.priceUSD)}`
}

export function TransactionsPanel({ events, reverseEvent = reverseSourceEvent }: { events: SourceEventDto[]; reverseEvent?: ReverseEvent }) {
  const [selected, setSelected] = useState<SourceEventDto>()
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const queryClient = useQueryClient()
  function selectEvent(event: SourceEventDto) {
    if (pendingRef.current) return
    setReason("")
    setError(undefined)
    setSelected(event)
  }
  async function confirm() {
    if (pendingRef.current) return
    if (!selected || reason.trim().length < 3) { setError("İptal nedenini yazın."); return }
    pendingRef.current = true
    setPending(true)
    setError(undefined)
    try {
      await reverseEvent(selected.id, reason.trim())
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.portfolioRoot }),
        queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.timeseriesRoot }),
        queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.dividendsRoot }),
        queryClient.invalidateQueries({ queryKey: dashboardQueryKeys.events }),
      ])
      toast.success("İşlem iptal edildi."); setSelected(undefined); setReason(""); setError(undefined)
    } catch (caught) { setError(caught instanceof Error ? caught.message : "İşlem iptal edilemedi.") }
    finally { pendingRef.current = false; setPending(false) }
  }
  return <>
    <Card><CardHeader><CardTitle><h2>İşlem Geçmişi</h2></CardTitle><CardDescription>Kaynak kayıtlar denetim geçmişi için silinmez; iptal edilen kayıtlar portföy hesaplarından çıkarılır.</CardDescription></CardHeader><CardContent>
      <div className="hidden md:block"><Table><TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Tür</TableHead><TableHead>Sembol</TableHead><TableHead>Tutar / adet</TableHead><TableHead>Durum</TableHead><TableHead className="text-right">İşlem</TableHead></TableRow></TableHeader><TableBody>{events.map((event) => <TableRow key={event.id}><TableCell>{formatMarketDate(event.marketDate)}</TableCell><TableCell>{eventLabel(event)}</TableCell><TableCell>{eventSymbol(event)}</TableCell><TableCell className="font-mono tabular-nums">{eventAmount(event)}</TableCell><TableCell>{event.reversedAt ? <Badge variant="secondary">İptal Edildi</Badge> : <Badge variant="outline">Aktif</Badge>}</TableCell><TableCell className="text-right">{!event.reversedAt ? <Button aria-label={`${eventSymbol(event)} ${eventLabel(event).toLocaleLowerCase("tr-TR")}ını iptal et`} onClick={() => selectEvent(event)} size="sm" variant="ghost">İptal Et</Button> : null}</TableCell></TableRow>)}</TableBody></Table></div>
      <div className="grid gap-3 md:hidden">{events.map((event) => <article className="rounded-lg border p-4" key={event.id}><div className="flex justify-between gap-3"><strong>{eventSymbol(event)} · {eventLabel(event)}</strong>{event.reversedAt ? <Badge variant="secondary">İptal Edildi</Badge> : <Badge variant="outline">Aktif</Badge>}</div><p className="mt-2 font-mono tabular-nums">{eventAmount(event)}</p><p className="mt-1 text-sm text-muted-foreground">{formatMarketDate(event.marketDate)}</p>{event.reversalReason ? <p className="mt-2 text-sm text-muted-foreground">İptal nedeni: {event.reversalReason}</p> : null}{!event.reversedAt ? <Button aria-label={`${eventSymbol(event)} ${eventLabel(event).toLocaleLowerCase("tr-TR")}ını iptal et`} className="mt-3" onClick={() => selectEvent(event)} size="sm" variant="outline">İptal Et</Button> : null}</article>)}</div>
    </CardContent></Card>
    <AlertDialog onOpenChange={(open) => { if (!open && !pendingRef.current) { setSelected(undefined); setReason(""); setError(undefined) } }} open={Boolean(selected)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Kaynak işlemi iptal et</AlertDialogTitle><AlertDialogDescription>Bu kayıt denetim geçmişi için silinmez. İptal edildiğinde portföy hesaplarından çıkarılır; iptal nedeni ve zamanı saklanır.</AlertDialogDescription></AlertDialogHeader><Field><FieldLabel htmlFor="reversal-reason">İptal nedeni</FieldLabel><Input disabled={pending} id="reversal-reason" onChange={(event) => setReason(event.target.value)} value={reason} />{error ? <FieldError>{error}</FieldError> : null}</Field><AlertDialogFooter><AlertDialogCancel disabled={pending}>Vazgeç</AlertDialogCancel><AlertDialogAction aria-busy={pending || undefined} disabled={pending} onClick={(event) => { event.preventDefault(); void confirm() }}>{pending ? "İptal ediliyor..." : "İptali Onayla"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>
}
