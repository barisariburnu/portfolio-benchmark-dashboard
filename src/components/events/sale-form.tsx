"use client"

import Decimal from "decimal.js"
import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { eventErrorMessage, nextIdempotencyKey, submitSourceEvent, type SubmitEvent } from "./event-form-utils"

export function SaleForm({ positions, onSuccess, submitEvent = submitSourceEvent }: { positions: Array<{ symbol: string; quantity: string }>; onSuccess: () => void; submitEvent?: SubmitEvent }) {
  const [draft, setDraft] = useState({ marketDate: new Date().toISOString().slice(0, 10), symbol: positions[0]?.symbol ?? "", priceUSD: "", quantity: "", commissionUSD: "0" })
  const [error, setError] = useState<string>()
  const idempotencyKey = useRef(nextIdempotencyKey("sale"))
  const available = positions.find((position) => position.symbol === draft.symbol)?.quantity ?? "0"
  const update = (field: keyof typeof draft) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }))
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(undefined)
    if (!draft.priceUSD || !draft.quantity || new Decimal(draft.quantity || 0).gt(available)) { setError(`Kullanılabilir adet: ${available}`); return }
    try {
      await submitEvent("/api/transactions/sales", { ...draft, symbol: draft.symbol.toUpperCase(), idempotencyKey: idempotencyKey.current })
      idempotencyKey.current = nextIdempotencyKey("sale"); onSuccess()
    } catch (caught) { setError(eventErrorMessage(caught)) }
  }
  return <form className="space-y-6" onSubmit={submit}><FieldGroup>
    <Field><FieldLabel htmlFor="sale-symbol">Sembol</FieldLabel><select className="border-input bg-background h-9 rounded-md border px-3 text-sm" id="sale-symbol" onChange={update("symbol")} value={draft.symbol}>{positions.map((position) => <option key={position.symbol} value={position.symbol}>{position.symbol}</option>)}</select><FieldDescription>Kullanılabilir adet: {available}</FieldDescription></Field>
    <Field><FieldLabel htmlFor="sale-date">Satış tarihi</FieldLabel><Input id="sale-date" onChange={update("marketDate")} type="date" value={draft.marketDate} /></Field>
    <Field><FieldLabel htmlFor="sale-quantity">Satılacak adet</FieldLabel><Input id="sale-quantity" min="0" onChange={update("quantity")} step="0.000000000001" type="number" value={draft.quantity} /></Field>
    <Field><FieldLabel htmlFor="sale-price">Satış fiyatı (USD/adet)</FieldLabel><Input id="sale-price" min="0" onChange={update("priceUSD")} step="0.00000001" type="number" value={draft.priceUSD} /></Field>
    <Field><FieldLabel htmlFor="sale-commission">Komisyon (USD)</FieldLabel><Input id="sale-commission" min="0" onChange={update("commissionUSD")} step="0.000001" type="number" value={draft.commissionUSD} /></Field>
    {error ? <FieldError>{error}</FieldError> : null}
  </FieldGroup><Button className="w-full" type="submit">Satışı Kaydet</Button></form>
}
