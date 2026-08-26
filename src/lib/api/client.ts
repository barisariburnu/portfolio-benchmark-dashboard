import type { ZodType } from "zod"

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly payload?: unknown) {
    super(message)
  }
}

export async function fetchJson<T>(url: string, schema: ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: init?.body ? { "content-type": "application/json", ...init.headers } : init?.headers,
    ...init,
  })
  const payload = await response.json().catch(() => null)
  if (response.status === 401 && typeof window !== "undefined") {
    window.location.assign("/login")
    throw new ApiError("Oturum süresi doldu.", 401, payload)
  }
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload
      ? String(payload.error)
      : "İstek tamamlanamadı."
    throw new ApiError(message, response.status, payload)
  }
  return schema.parse(payload)
}

export const dashboardQueryKeys = {
  portfolioRoot: ["portfolio"] as const,
  portfolio: (asOf?: string) => ["portfolio", asOf ?? "latest"] as const,
  timeseriesRoot: ["portfolio-timeseries"] as const,
  timeseries: (asOf?: string) => ["portfolio-timeseries", asOf ?? "latest"] as const,
  dividendsRoot: ["dividends"] as const,
  dividends: (filters: { asOf?: string; from?: string; to?: string; symbol?: string; kind?: string } = {}) => [
    "dividends", filters.asOf ?? "latest", filters.from ?? "all", filters.to ?? "all",
    filters.symbol ?? "all", filters.kind ?? "all",
  ] as const,
  events: ["source-events"] as const,
}
