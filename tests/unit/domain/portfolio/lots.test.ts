import { describe, expect, it } from "vitest"

import { money, price, quantity } from "@/domain/portfolio/money"
import { buildLotLedger, OversellError } from "@/domain/portfolio/lots"
import type { DividendEvent, Trade } from "@/domain/portfolio/types"

function trade(input: Partial<Trade> & Pick<Trade, "id" | "kind" | "symbol" | "marketDate" | "sequence" | "priceUSD" | "quantity">): Trade {
  return {
    eventType: "TRADE",
    userId: "user-1",
    commissionUSD: money("0"),
    ...input,
  }
}

function drip(input: Partial<DividendEvent> & Pick<DividendEvent, "id" | "symbol" | "marketDate" | "sequence" | "netUSD" | "reinvestmentPriceUSD" | "reinvestedQuantity">): DividendEvent {
  return {
    eventType: "DIVIDEND",
    kind: "DRIP",
    userId: "user-1",
    ...input,
  }
}

describe("FIFO lot accounting", () => {
  it("consumes BUY lots FIFO and preserves the unconsumed cost", () => {
    const ledger = buildLotLedger([
      trade({ id: "buy-1", kind: "BUY", symbol: "VTI", marketDate: "2025-01-02", sequence: 1, priceUSD: price("10"), quantity: quantity("1") }),
      trade({ id: "buy-2", kind: "BUY", symbol: "VTI", marketDate: "2025-01-03", sequence: 2, priceUSD: price("20"), quantity: quantity("1") }),
      trade({ id: "sell-1", kind: "SELL", symbol: "VTI", marketDate: "2025-01-04", sequence: 3, priceUSD: price("30"), quantity: quantity("1.5") }),
    ])

    expect(ledger.openLots).toHaveLength(1)
    expect(ledger.openLots[0]).toMatchObject({ sourceEventId: "buy-2", kind: "BUY" })
    expect(ledger.openLots[0].remainingQuantity.toString()).toBe("0.5")
    expect(ledger.openLots[0].unitCostUSD.toString()).toBe("20")
  })

  it("creates a separate zero-external-capital DRIP lot", () => {
    const ledger = buildLotLedger([
      trade({ id: "buy-1", kind: "BUY", symbol: "VTI", marketDate: "2025-01-02", sequence: 1, priceUSD: price("10"), quantity: quantity("1") }),
      drip({ id: "drip-1", symbol: "VTI", marketDate: "2025-02-01", sequence: 2, netUSD: money("2"), reinvestmentPriceUSD: price("20"), reinvestedQuantity: quantity("0.1") }),
    ])

    expect(ledger.openLots.map((lot) => ({ kind: lot.kind, quantity: lot.remainingQuantity.toString() }))).toEqual([
      { kind: "BUY", quantity: "1" },
      { kind: "DRIP", quantity: "0.1" },
    ])
  })

  it("uses stable identifiers to order otherwise equal events", () => {
    const ledger = buildLotLedger([
      trade({ id: "buy-b", kind: "BUY", symbol: "VTI", marketDate: "2025-01-02", sequence: 1, priceUSD: price("20"), quantity: quantity("1") }),
      trade({ id: "buy-a", kind: "BUY", symbol: "VTI", marketDate: "2025-01-02", sequence: 1, priceUSD: price("10"), quantity: quantity("1") }),
      trade({ id: "sell", kind: "SELL", symbol: "VTI", marketDate: "2025-01-03", sequence: 2, priceUSD: price("30"), quantity: quantity("1") }),
    ])

    expect(ledger.openLots[0].sourceEventId).toBe("buy-b")
    expect(ledger.openLots[0].unitCostUSD.toString()).toBe("20")
  })

  it("rejects an oversell and reports the available quantity", () => {
    expect(() => buildLotLedger([
      trade({ id: "buy-1", kind: "BUY", symbol: "VTI", marketDate: "2025-01-02", sequence: 1, priceUSD: price("10"), quantity: quantity("1") }),
      trade({ id: "sell-1", kind: "SELL", symbol: "VTI", marketDate: "2025-01-03", sequence: 2, priceUSD: price("20"), quantity: quantity("1.1") }),
    ])).toThrowError(new OversellError("VTI", "1.1", "1"))
  })
})
