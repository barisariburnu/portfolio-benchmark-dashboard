import { z } from "zod"

const decimalStringSchema = z.string().regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/)
const marketDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const qualityIssueSchema = z.object({
  code: z.enum(["STALE", "FALLBACK_DATE", "MISSING_PRICE", "MISSING_FX", "UNSUPPORTED_TOTAL_RETURN"]),
  message: z.string(),
  requestedDate: marketDateSchema,
  effectiveDate: marketDateSchema.optional(),
  symbol: z.string().optional(),
})

export const returnMetricSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("available"), value: decimalStringSchema }),
  z.object({ status: z.literal("unavailable"), reason: z.string() }),
])

const dividendBreakdownSchema = z.object({
  key: z.string(),
  netUSD: decimalStringSchema,
  netTRY: decimalStringSchema.optional(),
  grossUSD: decimalStringSchema.optional(),
  withholdingUSD: decimalStringSchema.optional(),
})

export const dividendSummarySchema = z.object({
  lifetimeNetUSD: decimalStringSchema,
  lifetimeNetTRY: decimalStringSchema.optional(),
  yearToDateNetUSD: decimalStringSchema,
  yearToDateNetTRY: decimalStringSchema.optional(),
  knownGrossUSD: decimalStringSchema,
  knownWithholdingUSD: decimalStringSchema,
  bySymbol: z.array(dividendBreakdownSchema),
  byType: z.array(dividendBreakdownSchema),
  byMonth: z.array(dividendBreakdownSchema),
  events: z.array(z.object({
    id: z.string(), marketDate: marketDateSchema, symbol: z.string(), kind: z.enum(["DRIP", "CASH"]),
    grossUSD: decimalStringSchema.optional(), withholdingUSD: decimalStringSchema.optional(),
    netUSD: decimalStringSchema, netTRY: decimalStringSchema.optional(), fxMarketDate: marketDateSchema.optional(),
    fxRate: decimalStringSchema.optional(),
  })),
  qualityIssues: z.array(qualityIssueSchema).default([]),
})

const lotSchema = z.object({
  id: z.string(), sourceEventId: z.string(), symbol: z.string(), openedOn: marketDateSchema,
  originalQuantity: decimalStringSchema, remainingQuantity: decimalStringSchema,
  unitCostUSD: decimalStringSchema, kind: z.enum(["BUY", "DRIP"]),
})
const positionSchema = z.object({
  symbol: z.string(), quantity: decimalStringSchema, averageCostUSD: decimalStringSchema,
  costBasisUSD: decimalStringSchema, currentPriceUSD: decimalStringSchema,
  valueUSD: decimalStringSchema, valueTRY: decimalStringSchema.optional(), gainUSD: decimalStringSchema,
  simpleReturn: decimalStringSchema, allocation: decimalStringSchema, lots: z.array(lotSchema),
})

const portfolioSchema = z.object({
  asOf: marketDateSchema,
  methodVersion: z.literal("pure-alternative-v1"),
  valueUSD: decimalStringSchema,
  valueTRY: decimalStringSchema.optional(),
  depositsUSD: decimalStringSchema,
  withdrawalsUSD: decimalStringSchema,
  netContributedUSD: decimalStringSchema,
  netContributedTRY: decimalStringSchema.optional(),
  commissionUSD: decimalStringSchema,
  cashUSD: decimalStringSchema,
  gainUSD: decimalStringSchema,
  gainTRY: decimalStringSchema.optional(),
  simpleReturn: returnMetricSchema,
  simpleReturnTRY: returnMetricSchema.optional(),
  xirr: returnMetricSchema,
  twr: returnMetricSchema,
  positions: z.array(positionSchema),
  dividends: dividendSummarySchema,
  qualityIssues: z.array(qualityIssueSchema),
})

const benchmarkSchema = z.object({
  symbol: z.string(),
  displayName: z.string(),
  method: z.literal("pure-adjusted-close"),
  units: decimalStringSchema,
  valueUSD: decimalStringSchema,
  valueTRY: decimalStringSchema.optional(),
  netContributedUSD: decimalStringSchema,
  commissionUSD: decimalStringSchema,
  differenceFromPortfolioUSD: decimalStringSchema,
  differenceFromPortfolioTRY: decimalStringSchema.optional(),
  simpleReturn: returnMetricSchema,
  xirr: returnMetricSchema,
  twr: returnMetricSchema,
  qualityIssues: z.array(qualityIssueSchema),
})

export const portfolioAnalysisSchema = z.object({
  asOf: marketDateSchema,
  methodVersion: z.literal("pure-alternative-v1"),
  portfolio: portfolioSchema,
  benchmarks: z.array(benchmarkSchema),
  dividends: dividendSummarySchema,
  qualityIssues: z.array(qualityIssueSchema),
})

const seriesValueSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("available"), valueUSD: decimalStringSchema, valueTRY: decimalStringSchema.optional(), simpleReturn: decimalStringSchema, simpleReturnTRY: decimalStringSchema.optional() }),
  z.object({ status: z.literal("unavailable"), reason: z.string() }),
])
export const performanceSeriesSchema = z.object({
  points: z.array(z.object({
    marketDate: marketDateSchema,
    portfolio: seriesValueSchema,
    benchmarks: z.record(z.string(), seriesValueSchema),
    qualityIssues: z.array(qualityIssueSchema),
  })),
  markers: z.array(z.object({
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
  z.object({ ...sourceBase, eventType: z.literal("CAPITAL_FLOW"), kind: z.enum(["DEPOSIT", "WITHDRAWAL"]), amountUSD: decimalStringSchema, linkedTradeId: z.string().optional() }),
  z.object({ ...sourceBase, eventType: z.literal("TRADE"), kind: z.enum(["BUY", "SELL"]), symbol: z.string(), priceUSD: decimalStringSchema, quantity: decimalStringSchema, commissionUSD: decimalStringSchema, capitalFlowId: z.string().optional() }),
  z.object({ ...sourceBase, eventType: z.literal("DIVIDEND"), kind: z.enum(["DRIP", "CASH"]), symbol: z.string(), grossUSD: decimalStringSchema.optional(), withholdingUSD: decimalStringSchema.optional(), netUSD: decimalStringSchema, reinvestmentPriceUSD: decimalStringSchema.optional(), reinvestedQuantity: decimalStringSchema.optional() }),
])
export const sourceEventsSchema = z.array(sourceEventSchema)

export type PortfolioAnalysisDto = z.infer<typeof portfolioAnalysisSchema>
export type DividendSummaryDto = z.infer<typeof dividendSummarySchema>
export type SourceEventDto = z.infer<typeof sourceEventSchema>
export type QualityIssueDto = z.infer<typeof qualityIssueSchema>
export type PerformanceSeriesDto = z.infer<typeof performanceSeriesSchema>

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
