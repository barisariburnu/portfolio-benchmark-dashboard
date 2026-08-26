import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"

import {
  decimalToString,
  displayMoney,
  fxRate,
  money,
  price,
  quantity,
  serializeDecimals,
  storedFxRate,
  storedMoney,
  storedPrice,
  storedQuantity,
} from "@/domain/portfolio/money"

describe("financial decimal values", () => {
  it("performs money arithmetic without binary floating-point drift", () => {
    expect(money("0.1").plus(money("0.2")).toString()).toBe("0.3")
  })

  it("uses half-up rounding only at declared boundaries", () => {
    expect(displayMoney("1.005")).toBe("1.01")
    expect(displayMoney("-1.005")).toBe("-1.01")
    expect(storedMoney("1.2345675").toFixed(6)).toBe("1.234568")
    expect(storedPrice("12.123456785").toFixed(8)).toBe("12.12345679")
    expect(storedQuantity("0.1234567890125").toFixed(12)).toBe("0.123456789013")
    expect(storedFxRate("42.123456785").toFixed(8)).toBe("42.12345679")
  })

  it("rejects non-finite money and non-positive unit values", () => {
    expect(() => money(Number.NaN)).toThrow(/finite/i)
    expect(() => money(Number.POSITIVE_INFINITY)).toThrow(/finite/i)
    expect(() => price("0")).toThrow(/positive/i)
    expect(() => quantity("-0.1")).toThrow(/positive/i)
    expect(() => fxRate("0")).toThrow(/positive/i)
  })

  it("serializes decimals as plain strings recursively without mutating input", () => {
    const input = {
      value: new Decimal("0.000000000001"),
      nested: [new Decimal("12345678901234567890.5"), { gain: new Decimal("-1.25") }],
      status: "available",
      missing: null,
    }

    const output = serializeDecimals(input)

    expect(output).toEqual({
      value: "0.000000000001",
      nested: ["12345678901234567890.5", { gain: "-1.25" }],
      status: "available",
      missing: null,
    })
    expect(input.value).toBeInstanceOf(Decimal)
    expect(decimalToString(new Decimal("1e-9"))).toBe("0.000000001")
  })
})
