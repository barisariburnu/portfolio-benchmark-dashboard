"use client"

import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { eventErrorMessage, nextIdempotencyKey, submitSourceEvent, type SubmitEvent } from "./event-form-utils"

export function DividendForm({ symbols, onSuccess, submitEvent = submitSourceEvent }: { symbols: string[]; onSuccess: () => void; submitEvent?: SubmitEvent }) {
  const [draft, setDraft] = useState({ kind: "DRIP" as "DRIP" | "CASH", symbol: symbols[0] ?? "", marketDate: new Date().toISOString().slice(0, 10), grossUSD: "", withholdingUSD: "", netUSD: "", reinvestmentPriceUSD: "", reinvestedQuantity: "" })
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const idempotencyKey = useRef(nextIdempotencyKey("dividend"))
  const update = (field: keyof typeof draft) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(undefined)
    if (!draft.marketDate || !draft.symbol || !draft.netUSD || (draft.kind === "DRIP" && (!draft.reinvestmentPriceUSD || !draft.reinvestedQuantity))) {
      setError("Seçilen temettü türü için zorunlu alanları doldurun.")
      return
    }
    const payload: Record<string, string> = {
      kind: draft.kind, symbol: draft.symbol.toUpperCase(), marketDate: draft.marketDate, netUSD: draft.netUSD,
      idempotencyKey: idempotencyKey.current,
      ...(draft.grossUSD ? { grossUSD: draft.grossUSD } : {}),
      ...(draft.withholdingUSD ? { withholdingUSD: draft.withholdingUSD } : {}),
      ...(draft.kind === "DRIP" ? { reinvestmentPriceUSD: draft.reinvestmentPriceUSD, reinvestedQuantity: draft.reinvestedQuantity } : {}),
    }
    setSubmitting(true)
    try {
      await submitEvent("/api/dividends", payload)
      idempotencyKey.current = nextIdempotencyKey("dividend")
      onSuccess()
    } catch (caught) { setError(eventErrorMessage(caught)) }
    finally { setSubmitting(false) }
  }

  return <form className="space-y-6" onSubmit={submit}>
    <FieldGroup>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="dividend-kind">Temettü türü</FieldLabel><select className="border-input bg-background h-9 rounded-md border px-3 text-sm" id="dividend-kind" onChange={update("kind")} value={draft.kind}><option value="DRIP">DRIP</option><option value="CASH">Nakit</option></select></Field>
        <Field><FieldLabel htmlFor="dividend-symbol">Sembol</FieldLabel><Input autoCapitalize="characters" id="dividend-symbol" list="dividend-symbols" onChange={update("symbol")} placeholder="VTI" value={draft.symbol} /><datalist id="dividend-symbols">{symbols.map((symbol) => <option key={symbol} value={symbol} />)}</datalist></Field>
      </div>
      <Field><FieldLabel htmlFor="dividend-date">Temettü tarihi</FieldLabel><Input id="dividend-date" onChange={update("marketDate")} type="date" value={draft.marketDate} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field><FieldLabel htmlFor="dividend-gross">Brüt temettü (USD)</FieldLabel><Input id="dividend-gross" min="0" onChange={update("grossUSD")} step="0.000001" type="number" value={draft.grossUSD} /></Field>
        <Field><FieldLabel htmlFor="dividend-withholding">Stopaj (USD)</FieldLabel><Input id="dividend-withholding" min="0" onChange={update("withholdingUSD")} step="0.000001" type="number" value={draft.withholdingUSD} /></Field>
        <Field><FieldLabel htmlFor="dividend-net">Net temettü (USD)</FieldLabel><Input id="dividend-net" min="0" onChange={update("netUSD")} step="0.000001" type="number" value={draft.netUSD} /></Field>
      </div>
      {draft.kind === "DRIP" ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="dividend-price">Yeniden yatırım fiyatı (USD/adet)</FieldLabel><Input id="dividend-price" min="0" onChange={update("reinvestmentPriceUSD")} step="0.00000001" type="number" value={draft.reinvestmentPriceUSD} /></Field>
        <Field><FieldLabel htmlFor="dividend-quantity">Yeniden yatırılan adet</FieldLabel><Input id="dividend-quantity" min="0" onChange={update("reinvestedQuantity")} step="0.000000000001" type="number" value={draft.reinvestedQuantity} /></Field>
      </div> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </FieldGroup>
    <Button className="w-full" disabled={submitting} type="submit">{submitting ? "Kaydediliyor…" : "Temettüyü Kaydet"}</Button>
  </form>
}
