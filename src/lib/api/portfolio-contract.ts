import { z } from "zod"

const decimalStringSchema = z.string().regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/)
const marketDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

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

export const createBenchmarkSchema = z.strictObject({ symbol: z.string() })

export const reorderBenchmarksSchema = z.strictObject({
  orderedIds: z.array(z.string().min(1)).refine(
    (ids) => new Set(ids).size === ids.length,
    { message: "Benchmark IDs must be unique" },
  ),
})

export const createBenchmarkResponseSchema = z.strictObject({
  benchmark: benchmarkDefinitionSchema,
})

export const qualityIssueSchema = z.strictObject({
  code: z.enum(["STALE", "FALLBACK_DATE", "MISSING_PRICE", "UNSUPPORTED_TOTAL_RETURN"]),
  message: z.string(),
  requestedDate: marketDateSchema,
  effectiveDate: marketDateSchema.optional(),
  symbol: z.string().optional(),
})

export const returnMetricSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("available"), value: decimalStringSchema }),
  z.strictObject({ status: z.literal("unavailable"), reason: z.string() }),
])

const dividendBreakdownSchema = z.strictObject({
  key: z.string(),
  netUSD: decimalStringSchema,
  grossUSD: decimalStringSchema.optional(),
  withholdingUSD: decimalStringSchema.optional(),
})

export const dividendSummarySchema = z.strictObject({
  lifetimeNetUSD: decimalStringSchema,
  yearToDateNetUSD: decimalStringSchema,
  knownGrossUSD: decimalStringSchema,
  knownWithholdingUSD: decimalStringSchema,
  bySymbol: z.array(dividendBreakdownSchema),
  byType: z.array(dividendBreakdownSchema),
  byMonth: z.array(dividendBreakdownSchema),
  events: z.array(z.strictObject({
    id: z.string(), marketDate: marketDateSchema, symbol: z.string(), kind: z.enum(["DRIP", "CASH"]),
    grossUSD: decimalStringSchema.optional(), withholdingUSD: decimalStringSchema.optional(),
    netUSD: decimalStringSchema,
  })),
  qualityIssues: z.array(qualityIssueSchema).default([]),
})

const lotSchema = z.strictObject({
  id: z.string(), sourceEventId: z.string(), symbol: z.string(), openedOn: marketDateSchema,
  originalQuantity: decimalStringSchema, remainingQuantity: decimalStringSchema,
  unitCostUSD: decimalStringSchema, kind: z.enum(["BUY", "DRIP"]),
})
const positionSchema = z.strictObject({
  symbol: z.string(), quantity: decimalStringSchema, averageCostUSD: decimalStringSchema,
  costBasisUSD: decimalStringSchema, currentPriceUSD: decimalStringSchema,
  valueUSD: decimalStringSchema, gainUSD: decimalStringSchema,
  simpleReturn: decimalStringSchema, allocation: decimalStringSchema, lots: z.array(lotSchema),
})

const portfolioSchema = z.strictObject({
  asOf: marketDateSchema,
  methodVersion: z.literal("pure-alternative-v1"),
  valueUSD: decimalStringSchema,
  depositsUSD: decimalStringSchema,
  withdrawalsUSD: decimalStringSchema,
  netContributedUSD: decimalStringSchema,
  commissionUSD: decimalStringSchema,
  cashUSD: decimalStringSchema,
  gainUSD: decimalStringSchema,
  simpleReturn: returnMetricSchema,
  xirr: returnMetricSchema,
  twr: returnMetricSchema,
  positions: z.array(positionSchema),
  dividends: dividendSummarySchema,
  qualityIssues: z.array(qualityIssueSchema),
})

const benchmarkBaseSchema = {
  id: z.string(),
  symbol: z.string(),
  displayName: z.string(),
  method: z.literal("pure-adjusted-close"),
  qualityIssues: z.array(qualityIssueSchema),
}
const benchmarkSchema = z.discriminatedUnion("status", [
  z.strictObject({
    ...benchmarkBaseSchema,
    status: z.literal("available"),
    units: decimalStringSchema,
    valueUSD: decimalStringSchema,
    netContributedUSD: decimalStringSchema,
    commissionUSD: decimalStringSchema,
    differenceFromPortfolioUSD: decimalStringSchema,
    simpleReturn: returnMetricSchema,
    xirr: returnMetricSchema,
    twr: returnMetricSchema,
  }),
  z.strictObject({
    ...benchmarkBaseSchema,
    status: z.literal("unavailable"),
  }),
])

export const portfolioAnalysisSchema = z.strictObject({
  asOf: marketDateSchema,
  methodVersion: z.literal("pure-alternative-v1"),
  portfolio: portfolioSchema,
  benchmarks: z.array(benchmarkSchema),
  dividends: dividendSummarySchema,
  qualityIssues: z.array(qualityIssueSchema),
})

const seriesValueSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("available"),
    valueUSD: decimalStringSchema,
    simpleReturn: decimalStringSchema,
  }),
  z.strictObject({
    status: z.literal("unavailable"),
    reason: z.string(),
    qualityIssues: z.array(qualityIssueSchema),
  }),
])
export const performanceSeriesSchema = z.strictObject({
  points: z.array(z.strictObject({
    marketDate: marketDateSchema,
    portfolio: seriesValueSchema,
    benchmarks: z.record(z.string(), seriesValueSchema),
    qualityIssues: z.array(qualityIssueSchema),
  })),
  markers: z.array(z.strictObject({
    id: z.string(), marketDate: marketDateSchema,
    kind: z.enum(["DEPOSIT", "WITHDRAWAL", "BUY", "SELL", "DRIP", "CASH"]),
    symbol: z.string().optional(),
  })),
  portfolioTwr: returnMetricSchema,
  benchmarkTwrs: z.record(z.string(), returnMetricSchema),
  qualityIssues: z.array(qualityIssueSchema),
})

const sourceBase = {
  id: z.string(), userId: z.string(), marketDate: marketDateSchema, sequence: z.number().int(),
  notes: z.string().optional(), createdAt: z.string().optional(), updatedAt: z.string().optional(),
  reversedAt: z.string().datetime().optional(), reversalReason: z.string().optional(),
}
const sourceEventSchema = z.discriminatedUnion("eventType", [
  z.strictObject({ ...sourceBase, eventType: z.literal("CAPITAL_FLOW"), kind: z.enum(["DEPOSIT", "WITHDRAWAL"]), amountUSD: decimalStringSchema, linkedTradeId: z.string().optional() }),
  z.strictObject({ ...sourceBase, eventType: z.literal("TRADE"), kind: z.enum(["BUY", "SELL"]), symbol: z.string(), priceUSD: decimalStringSchema, quantity: decimalStringSchema, commissionUSD: decimalStringSchema, capitalFlowId: z.string().optional() }),
  z.strictObject({ ...sourceBase, eventType: z.literal("DIVIDEND"), kind: z.enum(["DRIP", "CASH"]), symbol: z.string(), grossUSD: decimalStringSchema.optional(), withholdingUSD: decimalStringSchema.optional(), netUSD: decimalStringSchema, reinvestmentPriceUSD: decimalStringSchema.optional(), reinvestedQuantity: decimalStringSchema.optional() }),
])
export const sourceEventsSchema = z.array(sourceEventSchema)

export type PortfolioAnalysisDto = z.infer<typeof portfolioAnalysisSchema>
export type DividendSummaryDto = z.infer<typeof dividendSummarySchema>
export type SourceEventDto = z.infer<typeof sourceEventSchema>
export type QualityIssueDto = z.infer<typeof qualityIssueSchema>
export type PerformanceSeriesDto = z.infer<typeof performanceSeriesSchema>
export type BenchmarkDefinitionDto = z.infer<typeof benchmarkDefinitionSchema>
export type BenchmarkListDto = z.infer<typeof benchmarkListSchema>
export type CreateBenchmarkDto = z.infer<typeof createBenchmarkSchema>
export type ReorderBenchmarksDto = z.infer<typeof reorderBenchmarksSchema>

export function parsePortfolioAnalysis(value: unknown): PortfolioAnalysisDto {
  return portfolioAnalysisSchema.parse(value)
}

export function parseDividendSummary(value: unknown): DividendSummaryDto {
  return dividendSummarySchema.parse(value)
}

export function parseSourceEvents(value: unknown): SourceEventDto[] {
  return sourceEventsSchema.parse(value)
}

export function parsePerformanceSeries(value: unknown): PerformanceSeriesDto {
  return performanceSeriesSchema.parse(value)
}

export function parseBenchmarkList(value: unknown): BenchmarkListDto {
  return benchmarkListSchema.parse(value)
}
