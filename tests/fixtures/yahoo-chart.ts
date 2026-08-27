import type { YahooChartResult } from "@/lib/market-data/types"

const tradingPeriod = {
  timezone: "EDT",
  start: new Date("2026-08-27T13:30:00.000Z"),
  end: new Date("2026-08-27T20:00:00.000Z"),
  gmtoffset: -14_400,
}

export function yahooChartFixture(input: {
  symbol?: string
  currency?: string
  quotes?: YahooChartResult["quotes"]
} = {}): YahooChartResult {
  const symbol = input.symbol ?? "BALI"
  return {
    meta: {
      currency: input.currency ?? "USD",
      symbol,
      exchangeName: symbol === "TRY=X" ? "CCY" : "BTS",
      instrumentType: symbol === "TRY=X" ? "CURRENCY" : "ETF",
      firstTradeDate: new Date("2023-09-28T13:30:00.000Z"),
      regularMarketTime: new Date("2026-08-27T15:00:00.000Z"),
      gmtoffset: -14_400,
      timezone: "EDT",
      exchangeTimezoneName: "America/New_York",
      regularMarketPrice: symbol === "TRY=X" ? 48.13 : 34.71,
      priceHint: 2,
      currentTradingPeriod: {
        pre: tradingPeriod,
        regular: tradingPeriod,
        post: tradingPeriod,
      },
      dataGranularity: "1d",
      range: "",
      validRanges: ["1mo", "1y", "max"],
    },
    quotes: input.quotes ?? [
      {
        date: new Date("2026-08-26T13:30:00.000Z"),
        high: 35,
        low: 34,
        open: 34.5,
        close: 34.71,
        adjclose: 34.25,
        volume: 2_559_700,
      },
    ],
  }
}
