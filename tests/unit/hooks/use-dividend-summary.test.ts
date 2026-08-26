import { describe, expect, it } from "vitest"

import { dividendSummaryRequest } from "@/hooks/use-dividend-summary"

describe("dividendSummaryRequest", () => {
  it("maps period, symbol, and type filters to one stable server request", () => {
    expect(dividendSummaryRequest({
      asOf: "2025-12-31", from: "2025-01-01", to: "2025-06-30", symbol: " vti ", kind: "DRIP",
    })).toEqual({
      queryKey: ["dividends", "2025-12-31", "2025-01-01", "2025-06-30", "VTI", "DRIP"],
      url: "/api/dividends?asOf=2025-12-31&from=2025-01-01&to=2025-06-30&symbol=VTI&kind=DRIP",
    })
  })
})
