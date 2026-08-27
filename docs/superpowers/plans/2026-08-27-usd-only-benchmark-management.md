# USD-Only Portfolio and User-Managed Benchmarks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert the dashboard to a USD-only product and restore authenticated add, remove, empty-list, and accessible reorder management for benchmark symbols.

**Architecture:** Remove FX as a complete vertical slice while preserving the USD event ledger and adjusted-close benchmark engine. Add a user-owned benchmark command service behind uncached Next.js Route Handlers, then coordinate its TanStack Query browser cache with the portfolio and performance queries. Finish with a destructive-but-reversible Prisma migration, exact restore fingerprints, and loaded desktop/mobile production acceptance.

**Tech Stack:** Next.js 16.1 App Router Route Handlers, React 19, TypeScript 5, TanStack Query 5, Zod 4, Prisma 7.8, PostgreSQL 17, Decimal.js, dnd-kit, Vitest 4, Testing Library, Playwright 1.62, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-08-27-usd-only-benchmark-management-design.md`

## Global Constraints

- USD is the only accounting, input, API, chart, and display currency.
- Preserve every USD `CapitalFlow`, `Trade`, and `DividendEvent`; do not rewrite source-event amounts.
- Preserve lifetime and year-to-date net dividend totals exactly.
- Benchmarks use `pure-adjusted-close`; only external capital flows are copied, while real trades and dividends are not copied.
- Preserve the current linked-BUY commission behavior; never add a synthetic DRIP commission.
- An empty benchmark list is valid and must never trigger default reseeding.
- Removing a definition must not delete shared `MarketObservation` rows.
- Every benchmark mutation derives `userId` from the authenticated session.
- The PostgreSQL host exposure remains loopback-only at `127.0.0.1:55437`.
- Preserve unrelated and pre-existing working-tree changes. Fold the current restore-smoke, backup test, runbook, quickstart, and task-list changes into their matching tasks; do not reset them.
- Keep `specs/004-market-data-hydration/tasks.md` T043 and T044 unchecked until the stronger restore and loaded visual evidence actually pass.
- Read the checked-in Next.js 16 guides before implementation: `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`, `07-mutating-data.md`, `10-error-handling.md`, and `02-guides/client-side-data-fetching/tanstack-query.md`.
- Use `apply_patch` for hand edits, TDD for every behavior change, and a focused commit after each task.

## Pre-Implementation Spec Kit Gate

Run the project skills in this order before Task 1: `speckit-specify`, `speckit-plan`, `speckit-tasks`, then `speckit-analyze`. Use feature directory `specs/005-usd-only-benchmark-management/`. The artifacts must include `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/benchmarks.openapi.yaml`, `quickstart.md`, and `tasks.md`. Commit them as:

```bash
git add specs/005-usd-only-benchmark-management specs/004-market-data-hydration/tasks.md
git commit -m "docs: specify USD-only benchmark management"
```

Do not begin Task 1 until `speckit-analyze` reports no critical or high-severity inconsistency.

## File Responsibility Map

- `src/domain/portfolio/{types,portfolio,dividends,quality,money}.ts`: USD-only domain types and calculations.
- `src/services/portfolio/{build-portfolio-analysis,build-performance-series,repositories,prisma-repositories}.ts`: orchestration and persistence reads without FX.
- `src/lib/market-data/{types,yahoo-provider}.ts` and `src/services/market-data/*`: market-price hydration only.
- `src/lib/api/{portfolio-contract,client}.ts`: strict USD response contracts, benchmark contracts, API errors, and shared query keys.
- `src/services/portfolio/benchmark-definition-commands.ts`: normalization, owner-scoped create/delete/reorder, and domain error classes.
- `src/services/portfolio/benchmark-market-validation.ts`: adjusted-close hydration and counterfactual coverage validation before create.
- `src/app/api/benchmarks/**/route.ts`: authenticated HTTP mapping only; no duplicated business rules.
- `src/hooks/use-benchmark-definitions.ts`: one TanStack Query cache contract and mutation invalidation behavior.
- `src/components/dashboard/benchmark-manager.tsx`: add/remove/drag/keyboard/mobile management interaction.
- `src/components/dashboard/{benchmarks-panel,dashboard-shell,kpi-grid,performance-explorer,...}.tsx`: USD-only rendering and benchmark empty states.
- `prisma/migrations/20260827*_drop_fx_observation/migration.sql`: drop only `FxObservation`.
- `scripts/db-fingerprint.sql`: stable full-row retained-data fingerprint shared by restore code and tests.
- `scripts/db-restore-smoke.sh`: restore, migrate, and compare the exact fingerprint.
- `playwright.production.config.ts` and `tests/e2e/production-acceptance.spec.ts`: credential-from-environment, non-seeding production evidence.

---

### Task 1: Make the entire runtime and UI contract USD-only

**Files:**
- Modify: `src/domain/portfolio/types.ts`
- Modify: `src/domain/portfolio/money.ts`
- Modify: `src/domain/portfolio/quality.ts`
- Modify: `src/domain/portfolio/portfolio.ts`
- Modify: `src/domain/portfolio/dividends.ts`
- Modify: `src/services/portfolio/repositories.ts`
- Modify: `src/services/portfolio/prisma-repositories.ts`
- Modify: `src/services/portfolio/build-portfolio-analysis.ts`
- Modify: `src/services/portfolio/build-performance-series.ts`
- Modify: `src/lib/market-data/types.ts`
- Modify: `src/lib/market-data/yahoo-provider.ts`
- Modify: `src/services/market-data/ensure-observations.ts`
- Modify: `src/services/market-data/observation-refresh-store.ts`
- Modify: `src/services/market-data/prisma-observation-refresh-store.ts`
- Modify: `src/lib/yahoo-finance.ts`
- Modify: `src/app/api/portfolio/route.ts`
- Modify: `src/app/api/portfolio/timeseries/route.ts`
- Modify: `src/app/api/dividends/route.ts`
- Delete: `src/app/api/exchange-rate/route.ts`
- Modify: `src/lib/api/portfolio-contract.ts`
- Modify: `src/lib/api/client.ts`
- Modify: `src/lib/format-financial.ts`
- Modify: `src/hooks/use-dashboard-filters.ts`
- Modify: `src/components/dashboard/{dashboard-shell,dashboard-header,kpi-grid,assets-panel,overview-panel,dividends-panel,benchmarks-panel,performance-explorer}.tsx`
- Delete: `src/components/dashboard/currency-toggle.tsx`
- Delete: `src/components/dashboard/quality-alert.tsx`
- Delete: `src/components/transaction-table.tsx`
- Test: `tests/unit/domain/portfolio/{portfolio,dividends,quality,money}.test.ts`
- Test: `tests/unit/services/{build-portfolio-analysis,build-performance-series}.test.ts`
- Test: `tests/unit/services/market-data/{ensure-observations,observation-refresh-contracts}.test.ts`
- Test: `tests/unit/lib/market-data/yahoo-provider.test.ts`
- Test: `tests/unit/lib/api/portfolio-contract.test.ts`
- Test: `tests/contract/{portfolio-route,portfolio-timeseries-route,dividends-route,price-fx-routes}.test.ts`
- Test: `tests/components/dashboard/{dashboard-shell,kpi-grid,assets-panel,overview-panel,dividends-panel,benchmarks-panel,performance-explorer}.test.tsx`
- Test: `tests/helpers/{golden-repositories,observation-refresh-store,typed-golden-portfolio}.ts`
- Test: `tests/fixtures/golden-portfolio.ts`

**Interfaces:**
- Produces: `formatMoney(value?: string): string | undefined` and `formatSignedMoney(value?: string): string | undefined`.
- Produces: `MarketDataRepository.listMarketObservations(symbol, fromDate, throughDate)` as its only market-data read.
- Produces: `ObservationRefreshResult { refreshedSymbols; skippedSymbols; failures }` where every failure has `kind: "MARKET"`.
- Produces: USD-only `PortfolioAnalysisDto`, `DividendSummaryDto`, and `PerformanceSeriesDto` with strict Zod objects.
- Consumes: existing USD ledger fields and existing raw/adjusted `MarketObservation` values.

- [ ] **Step 1: Write failing USD-only domain and contract tests**

Add assertions that call calculations without an FX argument and reject/omit all TRY fields:

```ts
const result = calculateRealPortfolio({
  asOf: goldenPortfolio.asOf,
  capitalFlows: goldenPortfolio.capitalFlows,
  trades: goldenPortfolio.trades,
  dividends: goldenPortfolio.dividends,
  marketObservations: goldenPortfolio.marketObservations,
})
expect(result).not.toHaveProperty("valueTRY")
expect(result).not.toHaveProperty("netContributedTRY")

const validDividendSummary = {
  lifetimeNetUSD: "0",
  yearToDateNetUSD: "0",
  knownGrossUSD: "0",
  knownWithholdingUSD: "0",
  bySymbol: [],
  byType: [],
  byMonth: [],
  events: [],
  qualityIssues: [],
}
expect(() => dividendSummarySchema.parse({
  ...validDividendSummary,
  lifetimeNetTRY: "100",
})).toThrow()
```

Change the observation refresh tests to expect only symbols:

```ts
expect(await ensureObservations(input)).toEqual({
  refreshedSymbols: ["BALI"],
  skippedSymbols: [],
  failures: [],
})
expect("fxWrites" in store).toBe(false)
```

- [ ] **Step 2: Run the focused tests and verify the red state**

Run:

```powershell
npm.cmd test -- tests/unit/domain/portfolio/portfolio.test.ts tests/unit/domain/portfolio/dividends.test.ts tests/unit/services/build-portfolio-analysis.test.ts tests/unit/services/build-performance-series.test.ts tests/unit/services/market-data/ensure-observations.test.ts tests/unit/lib/api/portfolio-contract.test.ts
```

Expected: compilation or assertions fail because FX inputs and TRY properties still exist.

- [ ] **Step 3: Remove FX from domain, service, provider, repository, and route interfaces**

Make the central signatures exactly USD-only:

```ts
export interface CalculateRealPortfolioInput {
  asOf: MarketDate
  capitalFlows: readonly CapitalFlow[]
  trades: readonly Trade[]
  dividends: readonly DividendEvent[]
  marketObservations: readonly MarketObservation[]
}

export interface SummarizeDividendsInput {
  asOf: MarketDate
  dividends: readonly DividendEvent[]
}

export interface ObservationRefreshResult {
  refreshedSymbols: readonly string[]
  skippedSymbols: readonly string[]
  failures: readonly {
    kind: "MARKET"
    subject: string
    category: "PROVIDER_ERROR" | "EMPTY_RESPONSE" | "PERSISTENCE_ERROR"
  }[]
}
```

Delete `FxObservation`, `FxRate`, `storedFxRate`, `MISSING_FX`, `pair`, `fxHistory`, `fxState`, and `upsertFxObservations`. Make `ensureObservations` execute only `refreshMarket` calls. Update portfolio/timeseries/dividend routes to say `Gerekli piyasa verisi bulunamadı` and never request an FX repository.

- [ ] **Step 4: Make Zod DTOs and error descriptions strict and USD-only**

Use `z.strictObject` for monetary DTO objects. The value union is:

```ts
const seriesValueSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("available"),
    valueUSD: decimalStringSchema,
    simpleReturn: decimalStringSchema,
  }),
  z.strictObject({ status: z.literal("unavailable"), reason: z.string() }),
])
```

`ApiObservationIssue` accepts only `MISSING_PRICE | UNSUPPORTED_TOTAL_RETURN` and requires a symbol. `apiErrorDescription` must never use `USD/TRY` as a fallback subject.

- [ ] **Step 5: Simplify all dashboard rendering to USD and remove the quality-note region**

Use the formatter without a currency parameter:

```ts
export function formatMoney(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const decimal = new Decimal(value).toDecimalPlaces(2)
  const [integer, fraction] = decimal.abs().toFixed(2).split(".")
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return `${decimal.isNegative() ? "-" : ""}$${grouped}.${fraction}`
}
```

Remove `currency` props and conditions from every dashboard component. Remove `QualityAlert` from `DashboardShell`, delete its component, remove the currency query parameter from `useDashboardFilters`, and change the header description to `Kesin USD kayıtları ve saf toplam-getiri alternatifleri`.

- [ ] **Step 6: Delete obsolete FX route tests and retain USD price-route coverage**

Rename `tests/contract/price-fx-routes.test.ts` to `tests/contract/price-route.test.ts`. Keep current-price and historical-price assertions; delete exchange-rate mocks and assertions. Delete the unused legacy `transaction-table.tsx`; it is not imported anywhere and contains a separate TRY rendering path.

- [ ] **Step 7: Run focused and compilation gates**

Run:

```powershell
npm.cmd test -- tests/unit/domain/portfolio tests/unit/services tests/unit/lib/api/portfolio-contract.test.ts tests/contract tests/components/dashboard
npm.cmd run typecheck
npm.cmd run lint
```

Expected: all selected tests pass, TypeScript passes, and lint has no new warning.

- [ ] **Step 8: Commit the USD-only vertical**

```bash
git add src tests
git commit -m "refactor: make portfolio runtime USD only"
```

---

### Task 2: Add owner-scoped benchmark commands and Route Handlers

**Files:**
- Create: `src/services/portfolio/benchmark-definition-commands.ts`
- Create: `src/services/portfolio/benchmark-market-validation.ts`
- Create: `src/app/api/benchmarks/route.ts`
- Create: `src/app/api/benchmarks/[id]/route.ts`
- Create: `src/app/api/benchmarks/order/route.ts`
- Modify: `src/lib/api/portfolio-contract.ts`
- Modify: `src/lib/api/client.ts`
- Modify: `src/services/portfolio/repositories.ts`
- Modify: `src/services/portfolio/prisma-repositories.ts`
- Test: `tests/unit/services/benchmark-market-validation.test.ts`
- Test: `tests/integration/postgres/benchmark-definition-commands.test.ts`
- Test: `tests/contract/benchmark-routes.test.ts`

**Interfaces:**
- Consumes: `ensureObservations`, `simulatePureBenchmark`, `PortfolioRepositories`, and authenticated `userId`.
- Produces: `normalizeBenchmarkSymbol(value: string): string`.
- Produces: `createBenchmarkDefinition(input): Promise<BenchmarkDefinition>`.
- Produces: `deleteBenchmarkDefinition(input): Promise<void>`.
- Produces: `reorderBenchmarkDefinitions(input): Promise<readonly BenchmarkDefinition[]>`.
- Produces: `benchmarkDefinitionSchema`, `benchmarkListSchema`, `createBenchmarkSchema`, and `reorderBenchmarksSchema`.

- [ ] **Step 1: Write failing command tests for ownership, empty lists, cache retention, conflicts, and atomic order**

Seed two users and assert the command contract:

```ts
await expect(createBenchmarkDefinition({
  client: db,
  userId: "user-1",
  symbol: " spy ",
  validate: async () => undefined,
})).resolves.toMatchObject({ symbol: "SPY", displayName: "SPY", sortOrder: 0 })

await expect(reorderBenchmarkDefinitions({
  client: db,
  userId: "user-1",
  orderedIds: [foreignBenchmarkId],
})).rejects.toBeInstanceOf(BenchmarkOrderConflictError)
```

After delete, query `MarketObservation` and assert its row count is unchanged. Run two concurrent creates for `QQQ` and assert one succeeds, one is a `BenchmarkConflictError`, and one row exists.

- [ ] **Step 2: Run command tests and verify the red state**

Run:

```powershell
npm.cmd test -- tests/integration/postgres/benchmark-definition-commands.test.ts
```

Expected: module-not-found failure for `benchmark-definition-commands`.

- [ ] **Step 3: Implement normalized owner-scoped commands**

Define the public errors and signatures:

```ts
export class BenchmarkConflictError extends Error {}
export class BenchmarkNotFoundError extends Error {}
export class BenchmarkOrderConflictError extends Error {}

export function normalizeBenchmarkSymbol(value: string): string {
  const symbol = value.trim().toUpperCase()
  if (!/^[A-Z0-9.^=-]{1,20}$/.test(symbol)) {
    throw new RangeError("Sembol Yahoo Finance biçiminde olmalıdır.")
  }
  return symbol
}
```

`createBenchmarkDefinition` validates before writing, appends at `max(sortOrder) + 1`, stores `displayName = symbol` and `methodologyVersion = "pure-adjusted-close"`, and translates Prisma `P2002` to `BenchmarkConflictError`. `deleteBenchmarkDefinition` uses `deleteMany({ where: { id, userId } })`. `reorderBenchmarkDefinitions` verifies exact set equality inside one `$transaction` and writes dense zero-based order.

- [ ] **Step 4: Write failing market validation tests**

Cover adjusted-close validation and provider classification:

```ts
const validInput = {
  userId: goldenPortfolio.userId,
  symbol: "VTI",
  asOf: goldenPortfolio.asOf,
  repositories: createGoldenRepositories(),
  refresh: async () => ({
    refreshedSymbols: [],
    skippedSymbols: ["VTI"],
    failures: [],
  }),
}
await expect(validateBenchmarkMarketData(validInput)).resolves.toBeUndefined()
await expect(validateBenchmarkMarketData({
  ...validInput,
  refresh: async () => ({
    refreshedSymbols: [], skippedSymbols: [],
    failures: [{ kind: "MARKET", subject: "VTI", category: "PROVIDER_ERROR" }],
  }),
  repositories: {
    ...validInput.repositories,
    marketData: { listMarketObservations: async () => [] },
  },
})).rejects.toBeInstanceOf(BenchmarkProviderError)
```

Also assert `EMPTY_RESPONSE` maps to `BenchmarkUnavailableError`, retained adjusted observations allow success after a provider failure, and real dividend events do not change the benchmark valuation used for validation.

- [ ] **Step 5: Implement market validation using the existing benchmark engine**

Export:

```ts
export async function validateBenchmarkMarketData(input: {
  userId: string
  symbol: string
  asOf: MarketDate
  repositories: PortfolioRepositories
  refresh: (range: { symbols: readonly string[]; fromDate: MarketDate; asOf: MarketDate }) => Promise<ObservationRefreshResult>
}): Promise<void>
```

Load the user's events, hydrate from the first source-event date (or ten calendar days before `asOf` when there are no events), load retained observations, then call `simulatePureBenchmark` with the actual capital flows/trades/dividends. Prefer retained valid observations over a transient refresh failure.

- [ ] **Step 6: Write failing route contract tests**

Test `401`, `422`, `404`, `409`, and `503` mappings. Verify the client cannot submit `userId` because request schemas are strict:

```ts
const response = await POST(new NextRequest("https://portfolio.example/api/benchmarks", {
  method: "POST",
  body: JSON.stringify({ symbol: "SPY", userId: "user-2" }),
}))
expect(response.status).toBe(422)
```

- [ ] **Step 7: Implement uncached Route Handlers and exact API schemas**

Use these strict payloads:

```ts
export const createBenchmarkSchema = z.strictObject({ symbol: z.string() })
export const reorderBenchmarksSchema = z.strictObject({
  orderedIds: z.array(z.string().min(1)),
})
export const benchmarkDefinitionSchema = z.strictObject({
  id: z.string(),
  symbol: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int().nonnegative(),
  methodologyVersion: z.literal("pure-adjusted-close"),
})
export const benchmarkListSchema = z.strictObject({
  benchmarks: z.array(benchmarkDefinitionSchema),
})
```

Each handler calls `getUserFromRequest`. `GET` reads at request time; do not opt into static caching. In `[id]/route.ts`, resolve `const { id } = await context.params` per Next.js 16 route-context behavior.

- [ ] **Step 8: Run command, validation, route, and full type gates**

```powershell
npm.cmd test -- tests/unit/services/benchmark-market-validation.test.ts tests/integration/postgres/benchmark-definition-commands.test.ts tests/contract/benchmark-routes.test.ts
npm.cmd run typecheck
```

Expected: all pass.

- [ ] **Step 9: Commit the benchmark backend**

```bash
git add src/app/api/benchmarks src/services/portfolio src/lib/api tests/unit/services/benchmark-market-validation.test.ts tests/integration/postgres/benchmark-definition-commands.test.ts tests/contract/benchmark-routes.test.ts
git commit -m "feat: add owner-managed benchmark API"
```

---

### Task 3: Build accessible benchmark management and empty states

**Files:**
- Create: `src/hooks/use-benchmark-definitions.ts`
- Create: `src/components/dashboard/benchmark-manager.tsx`
- Modify: `src/components/dashboard/benchmarks-panel.tsx`
- Modify: `src/components/dashboard/dashboard-shell.tsx`
- Modify: `src/components/dashboard/kpi-grid.tsx`
- Modify: `src/components/dashboard/performance-explorer.tsx`
- Delete: `src/components/benchmark-selector.tsx`
- Test: `tests/unit/hooks/use-benchmark-definitions.test.tsx`
- Test: `tests/components/dashboard/benchmark-manager.test.tsx`
- Modify: `tests/components/dashboard/benchmarks-panel.test.tsx`
- Modify: `tests/components/dashboard/kpi-grid.test.tsx`
- Modify: `tests/e2e/dashboard-{desktop,mobile,accessibility,usability}.spec.ts`

**Interfaces:**
- Consumes: benchmark Route Handlers through `fetchJson` and `dashboardQueryKeys.benchmarks`.
- Produces: `useBenchmarkDefinitions()` with `query`, `add`, `remove`, and `reorder` operations.
- Produces: `BenchmarkManager({ open, onOpenChange })`.
- Produces: a benchmark panel that renders an optional empty list and opens the manager.

- [ ] **Step 1: Write failing hook tests for query identity, rollback, and invalidation**

Use a QueryClient and mocked fetch. Assert reorder optimistically changes only `dashboardQueryKeys.benchmarks`, restores the prior list on error, and on success invalidates all dependent roots:

```ts
expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: dashboardQueryKeys.benchmarks })
expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: dashboardQueryKeys.portfolioRoot })
expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: dashboardQueryKeys.timeseriesRoot })
```

- [ ] **Step 2: Implement the shared TanStack Query hook**

Add the key:

```ts
benchmarks: ["benchmark-definitions"] as const,
```

Use `useQuery` for `GET /api/benchmarks` and `useMutation` for add/delete/order. For reorder, call `cancelQueries`, store the previous list, set the optimistic order, restore it in `onError`, and invalidate benchmark/portfolio/timeseries keys in `onSettled`.

- [ ] **Step 3: Write failing component tests for add, errors, remove, empty list, and accessible order**

The tests must use visible labels rather than implementation selectors:

```ts
await userEvent.type(screen.getByLabelText("Benchmark sembolü"), "qqq")
await userEvent.click(screen.getByRole("button", { name: "Ekle" }))
expect(add).toHaveBeenCalledWith("QQQ")

await userEvent.click(screen.getByRole("button", { name: "SPY aşağı taşı" }))
expect(reorder).toHaveBeenCalledWith([secondId, firstId])
```

Assert the remove confirmation says cached prices remain reusable and an empty list says `Benchmark karşılaştırması isteğe bağlıdır.`

- [ ] **Step 4: Implement the responsive manager with dnd-kit and button alternatives**

Configure pointer and keyboard sensors:

```ts
const sensors = useSensors(
  useSensor(PointerSensor),
  useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
)
```

Use `SortableContext` with definition IDs, `verticalListSortingStrategy`, and `arrayMove`. Every row has a named drag handle, move-up, move-down, and remove action. Disable only the mutation currently in flight. Normalize the typed symbol visually before submit while leaving server validation authoritative.

- [ ] **Step 5: Connect the manager and benchmark empty states**

`BenchmarksPanel` owns its manager-open state and always renders `Benchmarkları Yönet`. When `analysis.benchmarks.length === 0`, render an `Empty` state instead of an empty table body. `KpiGrid` must show `Benchmark seçilmedi` rather than an unavailable numeric value. `PerformanceExplorer` must render only the portfolio line when the benchmark record is empty.

- [ ] **Step 6: Add desktop, mobile, drag, and keyboard E2E journeys**

Extend the seeded fixture to support the API mutations. The journeys must:

1. open `Benchmarkları Yönet`;
2. add `QQQ`;
3. move it before `SPY` by keyboard control;
4. verify the table and chart order;
5. remove both definitions;
6. verify the empty state persists after reload;
7. repeat the manager layout and move controls at 390px.

- [ ] **Step 7: Run component and E2E gates**

```powershell
npm.cmd test -- tests/unit/hooks/use-benchmark-definitions.test.tsx tests/components/dashboard/benchmark-manager.test.tsx tests/components/dashboard/benchmarks-panel.test.tsx tests/components/dashboard/kpi-grid.test.tsx
npm.cmd run test:e2e:desktop
npm.cmd run test:e2e:mobile
npm.cmd run test:e2e:keyboard
```

Expected: all pass with no horizontal overflow.

- [ ] **Step 8: Commit the benchmark manager**

```bash
git add src/hooks/use-benchmark-definitions.ts src/components/dashboard src/lib/api/client.ts tests/unit/hooks tests/components/dashboard tests/e2e
git rm src/components/benchmark-selector.tsx
git commit -m "feat: add accessible benchmark manager"
```

---

### Task 4: Clarify cancellation and localize recoverable data failures

**Files:**
- Modify: `src/components/dashboard/transactions-panel.tsx`
- Modify: `src/app/api/transactions/[id]/route.ts`
- Modify: `src/components/dashboard/data-region-state.tsx`
- Modify: `src/components/dashboard/dashboard-shell.tsx`
- Modify: `src/app/layout.tsx`
- Test: `tests/components/dashboard/transactions-panel.test.tsx`
- Test: `tests/components/dashboard/data-region-state.test.tsx`
- Test: `tests/components/dashboard/dashboard-shell.test.tsx`
- Modify: `tests/e2e/dashboard-{desktop,mobile}.spec.ts`

**Interfaces:**
- Preserves: internal `reverseSourceEvent` and database `reversedAt/reversalReason` semantics.
- Produces: user-facing `İptal Et`, `İptal Edildi`, and `İptal nedeni` copy.
- Produces: `DataRegionState({ state, description, onRetry? })` with an optional named retry button.

- [ ] **Step 1: Write failing copy and retry tests**

```ts
expect(screen.getByRole("button", { name: /iptal et/i })).toBeInTheDocument()
expect(screen.queryByText(/tersle|terslendi|tersleme/i)).not.toBeInTheDocument()

await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }))
expect(onRetry).toHaveBeenCalledOnce()
```

- [ ] **Step 2: Implement clear immutable-ledger cancellation copy**

Use the confirmation text exactly:

```text
Bu kayıt denetim geçmişi için silinmez. İptal edildiğinde portföy hesaplarından çıkarılır; iptal nedeni ve zamanı saklanır.
```

Keep the DELETE HTTP method and internal reversal command. Change route errors to `İptal nedeni gereklidir.` and user-facing component errors/toasts to cancellation language.

- [ ] **Step 3: Add retry actions only to failing regions**

Add `onRetry?: () => void` to `DataRegionState` and render `Yeniden Dene` only for `error` or `partial` states when supplied. Wire portfolio failure to `portfolioQuery.refetch` and performance failure to `seriesQuery.refetch`. Do not restore the removed quality-note section.

- [ ] **Step 4: Remove remaining TRY metadata and verify product copy**

Change the root metadata description to USD-only. Run:

```powershell
rg -n "TRY|USDTRY|USD/TRY|Veri kalitesi notu|Tersle|Terslendi|Tersleme" src
```

Expected: no operational or user-facing matches. Internal identifiers containing `reversal` are allowed.

- [ ] **Step 5: Run focused tests and commit**

```powershell
npm.cmd test -- tests/components/dashboard/transactions-panel.test.tsx tests/components/dashboard/data-region-state.test.tsx tests/components/dashboard/dashboard-shell.test.tsx
npm.cmd run typecheck
git add src tests
git commit -m "fix: clarify cancellation and data recovery UX"
```

---

### Task 5: Drop FX persistence and strengthen backup/restore evidence

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260827190000_drop_fx_observation/migration.sql`
- Create: `scripts/db-fingerprint.sql`
- Modify: `scripts/db-restore-smoke.sh`
- Modify: `tests/integration/postgres/backup.test.ts`
- Modify: `tests/integration/postgres/schema.test.ts`
- Modify: `tests/integration/postgres/observation-refresh-store.test.ts`
- Modify: `tests/integration/postgres/benchmark-backfill.test.ts`
- Modify: every PostgreSQL/e2e fixture truncation or seed that names `FxObservation`
- Modify: `tests/e2e/portfolio-fixture.ts`
- Modify: `docs/runbooks/database-backup-restore.md`
- Modify: `docs/runbooks/production-cutover.md`
- Modify: `specs/004-market-data-hydration/tasks.md`

**Interfaces:**
- Produces: a migration whose only destructive table action is `DROP TABLE "FxObservation"`.
- Produces: one-row `scripts/db-fingerprint.sql` output containing retained counts, totals, full source-event digests, benchmark digest, market-observation digest, and orphan count.
- Preserves: the already-added libpq-only removal of Prisma's `schema` URL parameter.

- [ ] **Step 1: Write failing schema and same-count corruption tests**

The schema test must assert:

```ts
expect(modelNames).not.toContain("FxObservation")
expect(tableNames).not.toContain("FxObservation")
```

In the restore test, restore a dump, capture the exact fingerprint, change one financial field without changing row count, and prove mismatch:

```ts
const before = await restored.query(fingerprintSql)
await restored.query(`update "Trade" set "commissionUSD" = "commissionUSD" + 0.01 where id = $1`, [tradeId])
const after = await restored.query(fingerprintSql)
expect(after.rows[0].trade_digest).not.toBe(before.rows[0].trade_digest)
expect(after.rows[0].trades).toBe(before.rows[0].trades)
```

- [ ] **Step 2: Run PostgreSQL tests and verify the red state**

```powershell
npm.cmd test -- tests/integration/postgres/schema.test.ts tests/integration/postgres/backup.test.ts
```

Expected: `FxObservation` still exists and full `trade_digest` is absent.

- [ ] **Step 3: Add the Prisma migration and remove all FX fixture dependencies**

The migration content is exactly:

```sql
DROP TABLE "FxObservation";
```

Remove the model from `schema.prisma`, generate Prisma Client, and remove FX table names/inserts from all tests and fixtures. Do not edit retained financial rows in the migration.

- [ ] **Step 4: Extract a stable full-row fingerprint**

In `scripts/db-fingerprint.sql`, create separate digests for `CapitalFlow`, `Trade`, and `DividendEvent`. Each digest uses `md5(string_agg(... ORDER BY "userId", "marketDate", sequence, id))` and includes every persisted column: IDs, owner, enum kind, market date, financial decimals, links, sequence, idempotency key, notes, reversal timestamp/reason, created timestamp, and updated timestamp. Use explicit `<NULL>` sentinels and epoch text for timestamps. Keep full benchmark and market-observation digests. Remove the FX digest because the post-migration schema does not contain that table.

- [ ] **Step 5: Make restore smoke consume the shared fingerprint**

Replace the inline here-document with:

```sh
fingerprint_path="${FINGERPRINT_SQL_PATH:-${app_dir}/scripts/db-fingerprint.sql}"
source_fingerprint="$(psql "$source_libpq_url" -v ON_ERROR_STOP=1 -Atf "$fingerprint_path")"
restore_fingerprint="$(psql "$restore_libpq_url" -v ON_ERROR_STOP=1 -Atf "$fingerprint_path")"
```

Keep checksum verification, empty-target refusal, migration deployment, committed-migration verification, URL query stripping for libpq only, and status output.

- [ ] **Step 6: Run migration, restore, and full PostgreSQL gates**

```powershell
npm.cmd run db:generate
npm.cmd run db:migrate:test
npm.cmd run test:postgres
```

Expected: all PostgreSQL tests pass, including same-count corruption detection and production-like `?schema=public` URLs.

- [ ] **Step 7: Update runbooks and task truthfulness**

Document the intentional FX row removal, retained-table fingerprints, DBeaver SSH tunnel/loopback endpoint, pre-migration dump, rollback-image pairing, and the negative corruption test. Keep 004 T043/T044 unchecked until Task 6 records actual evidence.

- [ ] **Step 8: Commit schema and restore hardening**

```bash
git add prisma scripts tests/integration/postgres tests/e2e/portfolio-fixture.ts docs/runbooks specs/004-market-data-hydration/tasks.md
git commit -m "chore: remove FX persistence and harden restore checks"
```

---

### Task 6: Verify, deploy, and record loaded production acceptance

**Files:**
- Create: `playwright.production.config.ts`
- Create: `tests/e2e/production-acceptance.spec.ts`
- Modify: `specs/005-usd-only-benchmark-management/quickstart.md`
- Modify: `specs/005-usd-only-benchmark-management/tasks.md`
- Modify: `specs/004-market-data-hydration/quickstart.md`
- Modify: `specs/004-market-data-hydration/tasks.md`
- Modify: `docs/runbooks/production-cutover.md`
- Create/update evidence under: `.artifacts/production-acceptance/`

**Interfaces:**
- Consumes: `PORTFOLIO_BASE_URL`, `PORTFOLIO_USERNAME`, and `PORTFOLIO_PASSWORD` from the process environment; never writes credentials to files or output.
- Produces: desktop 1440x900 and mobile 390x844 screenshots after content readiness assertions.
- Produces: authenticated response hashes, retained-table fingerprints, migration record, image digest, dump checksum, and database exposure evidence.

- [ ] **Step 1: Write the production acceptance test with content readiness gates**

Configure no local web server and two Chromium projects. Skip unless all three environment variables exist. The test must authenticate, then assert before screenshots:

```ts
await expect(page.getByRole("heading", { name: "Güncel Portföy" })).toBeVisible()
await expect(page.getByRole("heading", { name: "Toplam Temettü" })).toBeVisible()
await expect(page.locator("[data-chart]").or(page.locator(".recharts-surface"))).toBeVisible()
await page.getByRole("tab", { name: "Varlıklar" }).click()
await expect(page.getByRole("heading", { name: "Açık Varlıklar" })).toBeVisible()
await page.getByRole("tab", { name: "Benchmark" }).click()
await expect(page.getByRole("heading", { name: "Saf Alternatifler" })).toBeVisible()
await expect(page.getByText("Veriler hazırlanıyor")).toHaveCount(0)
```

Also assert no `Veri kalitesi notu`, TRY copy, generic load error, skeleton, or horizontal overflow.
Capture three files per project after their own readiness assertion:
`overview-<project>.png` with KPI/dividend/chart, `holdings-<project>.png` with the
loaded assets table, and `benchmark-manager-<project>.png` with the management
dialog open. Use six screenshots total; do not treat one tab state as evidence
for a different tab.

- [ ] **Step 2: Run all local verification gates from a clean build state**

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:e2e
git diff --check
```

Expected: all tests and build pass; only explicitly documented pre-existing lint warnings may remain.

- [ ] **Step 3: Run Spec Kit convergence and analysis**

Invoke `speckit-converge`; implement every appended task. Then invoke `speckit-analyze` and require no critical/high inconsistency. Do not mark acceptance tasks complete from code review alone.

- [ ] **Step 4: Create pre-deployment evidence and rollback assets**

On the server, from `/home/bariburnu/personal/portfolio-benchmark-dashboard`:

1. record current Git SHA and application image digest;
2. tag the current image with a timestamped rollback tag;
3. create a fresh custom-format PostgreSQL dump and adjacent SHA-256 file;
4. run restore smoke into a new empty temporary database;
5. record the retained fingerprint and the expected FX row count that the migration removes;
6. drop only the verified temporary restore database.

- [ ] **Step 5: Deploy the exact reviewed commit and run migrations**

Build a new image from the reviewed branch commit, run `prisma migrate deploy`, and replace only the portfolio application container. Do not alter the loopback database port mapping. If migration, health, or authenticated smoke fails, restore the paired dump and rollback image.

- [ ] **Step 6: Verify production APIs and deterministic financial output**

Authenticate without printing the cookie. Request `/api/portfolio` and `/api/portfolio/timeseries` twice for the same date. Require HTTP 200 and byte-equivalent repeated bodies. Record SHA-256 hashes, benchmark order, current holdings, lifetime/YTD net dividend values, absence of TRY fields, and absence of `/api/exchange-rate` from product traffic.

- [ ] **Step 7: Verify database exposure and DBeaver access pattern**

Confirm PostgreSQL accepts `127.0.0.1:55437` on the server, refuses the host's non-loopback address, and remains reachable from DBeaver through the documented SSH tunnel. Record commands and redacted outcomes, not passwords.

- [ ] **Step 8: Capture loaded desktop and mobile evidence**

Run:

```powershell
npx.cmd playwright test tests/e2e/production-acceptance.spec.ts --config=playwright.production.config.ts
```

Pass credentials only through environment variables. Inspect all six screenshots:
the chart and total dividends in both overview images, holdings in both holdings
images, and the open benchmark manager in both manager images. A loading skeleton
in any image is a failure.

- [ ] **Step 9: Record evidence and mark tasks only after proof**

Append exact commit/image/dump identifiers, checksums, response hashes, retained fingerprints, screenshot paths/hashes, and timestamps to the 005 quickstart and production runbook. Mark 004 T043/T044 complete only after the strengthened restore and loaded screenshots pass.

- [ ] **Step 10: Request final code review and commit evidence**

Invoke `superpowers:requesting-code-review`, resolve validated findings with TDD, rerun affected gates, then commit:

```bash
git add playwright.production.config.ts tests/e2e/production-acceptance.spec.ts specs docs .artifacts/production-acceptance
git commit -m "docs: record USD-only production acceptance"
git push origin codex/004-market-data-hydration
```

Do not merge yet. Use `superpowers:finishing-a-development-branch` only after the final reviewer reports ready, all evidence gates pass, and the user asks to merge.
