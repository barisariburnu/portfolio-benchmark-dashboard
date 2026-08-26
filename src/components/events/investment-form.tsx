"use client"

import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { eventErrorMessage, nextIdempotencyKey, submitSourceEvent, type SubmitEvent } from "./event-form-utils"

export function InvestmentForm({ onSuccess, submitEvent = submitSourceEvent }: { onSuccess: () => void; submitEvent?: SubmitEvent }) {
  const [draft, setDraft] = useState({ marketDate: new Date().toISOString().slice(0, 10), contributionUSD: "", symbol: "", priceUSD: "", quantity: "", commissionUSD: "0", notes: "" })
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const idempotencyKey = useRef(nextIdempotencyKey("investment"))
  const update = (field: keyof typeof draft) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!draft.marketDate || !draft.contributionUSD || !draft.symbol.trim() || !draft.priceUSD || !draft.quantity || !draft.commissionUSD) {
      setError("Tüm zorunlu alanları doldurun.")
      return
    }
    setSubmitting(true)
    try {
      await submitEvent("/api/transactions", {
        marketDate: draft.marketDate, contributionUSD: draft.contributionUSD, symbol: draft.symbol.trim().toUpperCase(),
        priceUSD: draft.priceUSD, quantity: draft.quantity, commissionUSD: draft.commissionUSD,
        idempotencyKey: idempotencyKey.current, ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
      })
      idempotencyKey.current = nextIdempotencyKey("investment")
      onSuccess()
    } catch (caught) {
      setError(eventErrorMessage(caught))
    } finally {
      setSubmitting(false)
    }
  }

  return <form className="space-y-6" onSubmit={submit}>
    <FieldGroup>
      <Field><FieldLabel htmlFor="investment-date">İşlem tarihi</FieldLabel><Input id="investment-date" onChange={update("marketDate")} type="date" value={draft.marketDate} /></Field>
      <Field><FieldLabel htmlFor="investment-contribution">USD katkı</FieldLabel><Input id="investment-contribution" inputMode="decimal" min="0" onChange={update("contributionUSD")} step="0.000001" type="number" value={draft.contributionUSD} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="investment-symbol">Sembol</FieldLabel><Input autoCapitalize="characters" id="investment-symbol" onChange={update("symbol")} placeholder="VTI" value={draft.symbol} /></Field>
        <Field><FieldLabel htmlFor="investment-price">Fiyat (USD/adet)</FieldLabel><Input id="investment-price" min="0" onChange={update("priceUSD")} step="0.00000001" type="number" value={draft.priceUSD} /></Field>
        <Field><FieldLabel htmlFor="investment-quantity">Adet</FieldLabel><Input id="investment-quantity" min="0" onChange={update("quantity")} step="0.000000000001" type="number" value={draft.quantity} /></Field>
        <Field><FieldLabel htmlFor="investment-commission">Komisyon (USD)</FieldLabel><Input id="investment-commission" min="0" onChange={update("commissionUSD")} step="0.000001" type="number" value={draft.commissionUSD} /></Field>
      </div>
      <Field><FieldLabel htmlFor="investment-notes">Not</FieldLabel><Textarea id="investment-notes" onChange={update("notes")} value={draft.notes} /></Field>
      {error ? <FieldError>{error}</FieldError> : null}
    </FieldGroup>
    <Button className="w-full" disabled={submitting} type="submit">{submitting ? "Kaydediliyor…" : "Katkı ve Alımı Kaydet"}</Button>
  </form>
}
