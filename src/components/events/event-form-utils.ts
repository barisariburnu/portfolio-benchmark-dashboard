import { ApiError } from "@/lib/api/client"

export type SubmitEvent = (url: string, payload: Record<string, string>) => Promise<unknown>

export async function submitSourceEvent(url: string, payload: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const message = body && typeof body === "object" && "error" in body ? String(body.error) : "İşlem kaydedilemedi."
    throw new ApiError(message, response.status, body)
  }
  return body
}

export function eventErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "İşlem kaydedilemedi."
}

export function nextIdempotencyKey(prefix: string) {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${id}`
}
