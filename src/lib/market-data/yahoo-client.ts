import YahooFinance from "yahoo-finance2"
import type { YahooFinanceOptions } from "yahoo-finance2/lib/options"

import type { YahooChartResult } from "./types"

export interface YahooChartClient {
  chart(symbol: string, options: {
    period1: string
    period2: string
    interval: "1d"
    return: "array"
  }): Promise<YahooChartResult>
}

type YahooClientConstructor = (options: YahooFinanceOptions) => YahooChartClient

const defaultConstructor: YahooClientConstructor = (options) => (
  new YahooFinance(options) as YahooChartClient
)

export function createYahooClient(
  construct: YahooClientConstructor = defaultConstructor,
): YahooChartClient {
  return construct({
    suppressNotices: ["yahooSurvey", "ripHistorical"],
    queue: { concurrency: 2, interval: 250 },
  })
}
