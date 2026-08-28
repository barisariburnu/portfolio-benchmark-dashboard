import type { ZodType } from "zod"
import type { QualityIssueDto } from "./portfolio-contract"

const observationIssueCodes = new Set([
  "MISSING_PRICE",
  "UNSUPPORTED_TOTAL_RETURN",
])

interface ApiObservationIssue {
  code: "MISSING_PRICE" | "UNSUPPORTED_TOTAL_RETURN"
  requestedDate: string
  symbol: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function apiErrorMessage(payload: unknown): string {
  if (!isRecord(payload)) return "İstek tamamlanamadı."
  if (typeof payload.error === "string") return payload.error
  if (isRecord(payload.error) && typeof payload.error.message === "string") {
    return payload.error.message
  }
  return "İstek tamamlanamadı."
}

function parseObservationIssues(payload: unknown): ApiObservationIssue[] {
  if (!isRecord(payload) || !Array.isArray(payload.qualityIssues)) return []

  return payload.qualityIssues.flatMap((value): ApiObservationIssue[] => {
    if (!isRecord(value)
      || typeof value.code !== "string"
      || !observationIssueCodes.has(value.code)
      || typeof value.requestedDate !== "string"
      || !/^\d{4}-\d{2}-\d{2}$/.test(value.requestedDate)) {
      return []
    }

    const symbol = typeof value.symbol === "string" && value.symbol.trim()
      ? value.symbol.trim().toUpperCase()
      : undefined
    if (!symbol) return []

    return [{
      code: value.code as ApiObservationIssue["code"],
      requestedDate: value.requestedDate,
      symbol,
    }]
  })
}

function formatObservationDate(value: string): string | undefined {
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) return undefined
  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

export function observationIssueDescription(
  issue: Pick<QualityIssueDto, "code" | "requestedDate" | "symbol">,
): string | undefined {
  const symbol = issue.symbol?.trim().toUpperCase()
  const requestedDate = formatObservationDate(issue.requestedDate)
  if (!symbol || !requestedDate) return undefined
  if (issue.code !== "MISSING_PRICE" && issue.code !== "UNSUPPORTED_TOTAL_RETURN") return undefined
  const observation = issue.code === "UNSUPPORTED_TOTAL_RETURN"
    ? "düzeltilmiş toplam getiri verisi"
    : "izin verilen piyasa verisi"
  return `${symbol} için ${requestedDate} tarihinde ${observation} bulunamadı.`
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly payload?: unknown) {
    super(message)
  }
}

export function apiErrorDescription(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined
  if (!(error instanceof ApiError) || error.status !== 422) return error.message

  const descriptions = parseObservationIssues(error.payload)
    .flatMap((issue) => observationIssueDescription(issue) ?? [])

  return descriptions.length > 0 ? descriptions.join(" ") : error.message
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
    throw new ApiError(apiErrorMessage(payload), response.status, payload)
  }
  if (response.status === 204) return schema.parse(undefined)
  return schema.parse(payload)
}

export const dashboardQueryKeys = {
  benchmarks: ["benchmark-definitions"] as const,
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
