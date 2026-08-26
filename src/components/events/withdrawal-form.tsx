"use client"

import Decimal from "decimal.js"
import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { formatMoney } from "@/lib/format-financial"
import { eventErrorMessage, nextIdempotencyKey, submitSourceEvent, type SubmitEvent } from "./event-form-utils"

export function WithdrawalForm({ availableCashUSD, onSuccess, submitEvent = submitSourceEvent }: { availableCashUSD: string; onSuccess: () => void; submitEvent?: SubmitEvent }) {
  const [draft, setDraft] = useState({ marketDate: new Date().toISOString().slice(0, 10), amountUSD: "", notes: "" })
  const [error, setError] = useState<string>()
  const idempotencyKey = useRef(nextIdempotencyKey("withdrawal"))
  const update = (field: keyof typeof draft) => (event: React.ChangeEvent<HTMLInputElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }))
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(undefined)
    if (!draft.amountUSD || new Decimal(draft.amountUSD || 0).gt(availableCashUSD)) { setError(`Kullanılabilir nakit: ${formatMoney(availableCashUSD, "USD")}`); return }
    try {
      await submitEvent("/api/capital-flows", { kind: "WITHDRAWAL", ...draft, idempotencyKey: idempotencyKey.current })
      idempotencyKey.current = nextIdempotencyKey("withdrawal"); onSuccess()
    } catch (caught) { setError(eventErrorMessage(caught)) }
  }
  return <form className="space-y-6" onSubmit={submit}><FieldGroup>
    <Field><FieldLabel htmlFor="withdrawal-date">Çekim tarihi</FieldLabel><Input id="withdrawal-date" onChange={update("marketDate")} type="date" value={draft.marketDate} /></Field>
    <Field><FieldLabel htmlFor="withdrawal-amount">Çekilecek tutar (USD)</FieldLabel><Input id="withdrawal-amount" min="0" onChange={update("amountUSD")} step="0.000001" type="number" value={draft.amountUSD} /><FieldDescription>Kullanılabilir nakit: {formatMoney(availableCashUSD, "USD")}</FieldDescription></Field>
    <Field><FieldLabel htmlFor="withdrawal-notes">Not</FieldLabel><Input id="withdrawal-notes" onChange={update("notes")} value={draft.notes} /></Field>
    {error ? <FieldError>{error}</FieldError> : null}
  </FieldGroup><Button className="w-full" type="submit">Çekimi Kaydet</Button></form>
}
