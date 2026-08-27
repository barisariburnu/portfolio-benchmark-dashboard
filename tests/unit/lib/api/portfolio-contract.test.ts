import { describe, expect, it } from "vitest"

import {
  parseDividendSummary,
  parsePortfolioAnalysis,
  parseSourceEvents,
} from "@/lib/api/portfolio-contract"

const returnMetric = { status: "available", value: "10.25" }
const dividends = {
  lifetimeNetUSD: "42.5", yearToDateNetUSD: "12.5",
  knownGrossUSD: "50", knownWithholdingUSD: "7.5",
  bySymbol: [{ key: "VTI", netUSD: "42.5" }],
  byType: [{ key: "DRIP", netUSD: "30" }, { key: "CASH", netUSD: "12.5" }],
  byMonth: [{ key: "2025-01", netUSD: "42.5" }],
  events: [],
}

describe("portfolio API contract parsing", () => {
  it("preserves exact decimal strings and discriminated return states", () => {
    const parsed = parsePortfolioAnalysis({
      asOf: "2025-12-31", methodVersion: "pure-alternative-v1",
      portfolio: {
        asOf: "2025-12-31", methodVersion: "pure-alternative-v1", valueUSD: "1234.56789",
        depositsUSD: "1000", withdrawalsUSD: "0", netContributedUSD: "1000",
        commissionUSD: "1", cashUSD: "0", gainUSD: "233.56789",
        simpleReturn: returnMetric, xirr: returnMetric,
        twr: { status: "unavailable", reason: "not enough periods" }, positions: [],
        dividends, qualityIssues: [],
      },
      benchmarks: [{
        symbol: "VTI", displayName: "US Market", method: "pure-adjusted-close", units: "4.2",
        valueUSD: "1200", netContributedUSD: "999", commissionUSD: "1",
        differenceFromPortfolioUSD: "34.56789", simpleReturn: returnMetric, xirr: returnMetric,
        twr: returnMetric, qualityIssues: [],
      }],
      dividends, qualityIssues: [],
    })
    expect(parsed.portfolio.valueUSD).toBe("1234.56789")
    expect(parsed.portfolio.twr).toEqual({ status: "unavailable", reason: "not enough periods" })
  })

  it("rejects binary JSON numbers at the financial boundary", () => {
    expect(() => parseDividendSummary({ ...dividends, lifetimeNetUSD: 42.5 })).toThrow()
  })

  it("rejects TRY fields from strict USD-only dividend objects", () => {
    expect(() => parseDividendSummary({
      ...dividends,
      lifetimeNetTRY: "100",
    })).toThrow()
  })

  it("rejects TRY fields from capital-flow source events", () => {
    expect(() => parseSourceEvents([{
      eventType: "CAPITAL_FLOW", id: "f1", userId: "u1", kind: "DEPOSIT",
      marketDate: "2025-01-02", amountUSD: "100", amountTRY: "3500", sequence: 0,
    }])).toThrow()
  })

  it("rejects TRY fields from trade source events", () => {
    expect(() => parseSourceEvents([{
      eventType: "TRADE", id: "t1", userId: "u1", kind: "BUY", symbol: "VTI",
      marketDate: "2025-01-02", priceUSD: "99", priceTRY: "3465",
      quantity: "1", commissionUSD: "1", sequence: 1,
    }])).toThrow()
  })

  it("rejects TRY fields from dividend source events", () => {
    expect(() => parseSourceEvents([{
      eventType: "DIVIDEND", id: "d1", userId: "u1", kind: "CASH", symbol: "VTI",
      marketDate: "2025-01-03", netUSD: "5", netTRY: "175", sequence: 2,
    }])).toThrow()
  })

  it("validates unified source event variants", () => {
    const parsed = parseSourceEvents([{
      eventType: "CAPITAL_FLOW", id: "f1", userId: "u1", kind: "DEPOSIT",
      marketDate: "2025-01-02", amountUSD: "100", sequence: 0,
    }, {
      eventType: "TRADE", id: "t1", userId: "u1", kind: "BUY", symbol: "VTI",
      marketDate: "2025-01-02", priceUSD: "99", quantity: "1", commissionUSD: "1", sequence: 1,
      reversedAt: "2025-02-01T12:00:00.000Z", reversalReason: "Broker ekstresi düzeltmesi",
    }])
    expect(parsed.map((event) => event.eventType)).toEqual(["CAPITAL_FLOW", "TRADE"])
    expect(parsed[1]).toMatchObject({ reversedAt: "2025-02-01T12:00:00.000Z", reversalReason: "Broker ekstresi düzeltmesi" })
  })
})
