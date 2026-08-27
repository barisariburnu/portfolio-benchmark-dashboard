import type { MarketDate } from "../../domain/portfolio/types"
import type { MarketHistoryProvider } from "../../lib/market-data/types"
import type {
  ObservationRefreshFailure,
  ObservationRefreshResult,
  ObservationRefreshState,
  ObservationRefreshStore,
} from "./observation-refresh-store"

export interface EnsureObservationsInput {
  provider: MarketHistoryProvider
  store: ObservationRefreshStore
  symbols: readonly string[]
  fromDate: MarketDate
  asOf: MarketDate
  now?: () => Date
}

type MarketOutcome =
  | { status: "refreshed"; symbol: string }
  | { status: "skipped"; symbol: string }
  | { status: "failed"; failure: ObservationRefreshFailure }

type FxOutcome =
  | { status: "refreshed" }
  | { status: "skipped" }
  | { status: "failed"; failure: ObservationRefreshFailure }

const inFlightByStore = new WeakMap<
  ObservationRefreshStore,
  Map<string, Promise<ObservationRefreshResult>>
>()

function normalizeSymbols(symbols: readonly string[]): string[] {
  const normalized = new Set<string>()
  for (const value of symbols) {
    const symbol = value.trim().toUpperCase()
    if (symbol) normalized.add(symbol)
  }
  return [...normalized]
}

function wasFetchedOn(lastFetchedAt: string | undefined, marketDate: MarketDate): boolean {
  if (!lastFetchedAt) return false
  const fetchedAt = new Date(lastFetchedAt)
  return !Number.isNaN(fetchedAt.getTime())
    && fetchedAt.toISOString().slice(0, 10) === marketDate
}

function marketDay(value: MarketDate): number {
  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new TypeError(`Invalid market date: ${value}`)
  }
  return Math.floor(parsed.getTime() / 86_400_000)
}

function hasBoundaryCoverage(
  state: ObservationRefreshState,
  fromDate: MarketDate,
  throughDate: MarketDate,
): boolean {
  if (!state.firstMarketDate || !state.lastMarketDate) return false
  const firstDistance = marketDay(state.firstMarketDate) - marketDay(fromDate)
  const lastDistance = marketDay(throughDate) - marketDay(state.lastMarketDate)
  return firstDistance >= 0 && firstDistance <= 10
    && lastDistance >= 0 && lastDistance <= 10
}

function needsRefresh(
  state: ObservationRefreshState,
  isCurrentValuation: boolean,
  today: MarketDate,
  fromDate: MarketDate,
  throughDate: MarketDate,
): boolean {
  if (state.rowCount === 0) return true
  if (isCurrentValuation) {
    return !wasFetchedOn(state.lastFetchedAt, today)
      || !hasBoundaryCoverage(state, fromDate, throughDate)
  }
  return !hasBoundaryCoverage(state, fromDate, throughDate)
}

function failure(
  kind: ObservationRefreshFailure["kind"],
  subject: string,
  category: ObservationRefreshFailure["category"],
): ObservationRefreshFailure {
  return { kind, subject, category }
}

async function refreshMarket(
  input: EnsureObservationsInput,
  symbol: string,
  fetchedAt: string,
  today: MarketDate,
): Promise<MarketOutcome> {
  let state: ObservationRefreshState
  try {
    state = await input.store.marketState({
      symbol,
      source: input.provider.source,
      fromDate: input.fromDate,
      throughDate: input.asOf,
    })
  } catch {
    return { status: "failed", failure: failure("MARKET", symbol, "PERSISTENCE_ERROR") }
  }

  if (!needsRefresh(state, input.asOf === today, today, input.fromDate, input.asOf)) {
    return { status: "skipped", symbol }
  }

  let observations
  try {
    observations = await input.provider.marketHistory({
      symbol,
      fromDate: input.fromDate,
      throughDate: input.asOf,
      fetchedAt,
    })
  } catch {
    return { status: "failed", failure: failure("MARKET", symbol, "PROVIDER_ERROR") }
  }

  if (observations.length === 0) {
    return { status: "failed", failure: failure("MARKET", symbol, "EMPTY_RESPONSE") }
  }

  try {
    await input.store.upsertMarketObservations(observations)
  } catch {
    return { status: "failed", failure: failure("MARKET", symbol, "PERSISTENCE_ERROR") }
  }
  return { status: "refreshed", symbol }
}

async function refreshFx(
  input: EnsureObservationsInput,
  fetchedAt: string,
  today: MarketDate,
): Promise<FxOutcome> {
  let state: ObservationRefreshState
  try {
    state = await input.store.fxState({
      pair: "USDTRY",
      source: input.provider.source,
      fromDate: input.fromDate,
      throughDate: input.asOf,
    })
  } catch {
    return { status: "failed", failure: failure("FX", "USDTRY", "PERSISTENCE_ERROR") }
  }

  if (!needsRefresh(state, input.asOf === today, today, input.fromDate, input.asOf)) {
    return { status: "skipped" }
  }

  let observations
  try {
    observations = await input.provider.fxHistory({
      pair: "USDTRY",
      fromDate: input.fromDate,
      throughDate: input.asOf,
      fetchedAt,
    })
  } catch {
    return { status: "failed", failure: failure("FX", "USDTRY", "PROVIDER_ERROR") }
  }

  if (observations.length === 0) {
    return { status: "failed", failure: failure("FX", "USDTRY", "EMPTY_RESPONSE") }
  }

  try {
    await input.store.upsertFxObservations(observations)
  } catch {
    return { status: "failed", failure: failure("FX", "USDTRY", "PERSISTENCE_ERROR") }
  }
  return { status: "refreshed" }
}

async function executeRefresh(
  input: EnsureObservationsInput,
  symbols: readonly string[],
  now: Date,
): Promise<ObservationRefreshResult> {
  if (Number.isNaN(now.getTime())) throw new TypeError("Refresh clock returned an invalid instant")
  const fetchedAt = now.toISOString()
  const today = fetchedAt.slice(0, 10)

  const [marketOutcomes, fxOutcome] = await Promise.all([
    Promise.all(symbols.map((symbol) => refreshMarket(input, symbol, fetchedAt, today))),
    refreshFx(input, fetchedAt, today),
  ])

  const failures = marketOutcomes.flatMap((outcome) => (
    outcome.status === "failed" ? [outcome.failure] : []
  ))
  if (fxOutcome.status === "failed") failures.push(fxOutcome.failure)

  return {
    refreshedSymbols: marketOutcomes.flatMap((outcome) => (
      outcome.status === "refreshed" ? [outcome.symbol] : []
    )),
    skippedSymbols: marketOutcomes.flatMap((outcome) => (
      outcome.status === "skipped" ? [outcome.symbol] : []
    )),
    fxStatus: fxOutcome.status,
    failures,
  }
}

export function ensureObservations(
  input: EnsureObservationsInput,
): Promise<ObservationRefreshResult> {
  const symbols = normalizeSymbols(input.symbols)
  const now = (input.now ?? (() => new Date()))()
  const today = Number.isNaN(now.getTime()) ? "invalid" : now.toISOString().slice(0, 10)
  const key = [input.provider.source, input.fromDate, input.asOf, today, ...symbols].join("|")
  const storeFlights = inFlightByStore.get(input.store) ?? new Map()
  inFlightByStore.set(input.store, storeFlights)

  const existing = storeFlights.get(key)
  if (existing) return existing

  const pending = executeRefresh(input, symbols, now)
  storeFlights.set(key, pending)
  void pending.finally(() => {
    if (storeFlights.get(key) === pending) storeFlights.delete(key)
  })
  return pending
}
