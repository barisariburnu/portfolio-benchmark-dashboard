import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"

import { goldenPortfolio } from "../../fixtures/golden-portfolio"

describe("golden portfolio fixture", () => {
  it("reconciles manually verified USD capital, cash, holdings, dividends, and benchmark totals", () => {
    const expected = goldenPortfolio.expected

    const deposits = new Decimal("1001").plus("501")
    const withdrawals = new Decimal("100")
    expect(deposits.toFixed(2)).toBe(expected.depositsUSD)
    expect(withdrawals.toFixed(2)).toBe(expected.withdrawalsUSD)
    expect(deposits.minus(withdrawals).toFixed(2)).toBe(expected.netContributedUSD)

    const aaplQuantity = new Decimal("10").plus("0.2").minus("2")
    const msftQuantity = new Decimal("5").plus("0.1")
    expect(aaplQuantity.toFixed(6)).toBe(expected.positions[0].quantity)
    expect(msftQuantity.toFixed(6)).toBe(expected.positions[1].quantity)

    const cash = new Decimal("8").plus(new Decimal("120").times("2").minus("1")).minus("100").plus("12")
    const positionValue = aaplQuantity.times("150").plus(msftQuantity.times("130"))
    expect(cash.toFixed(2)).toBe(expected.cashUSD)
    expect(positionValue.plus(cash).toFixed(2)).toBe(expected.valueUSD)

    const dividendNet = new Decimal("20").plus("8").plus("11").plus("12")
    const dividendYtd = new Decimal("11").plus("12")
    expect(dividendNet.toFixed(2)).toBe(expected.dividends.lifetimeNetUSD)
    expect(dividendYtd.toFixed(2)).toBe(expected.dividends.yearToDateNetUSD)

    const benchmarkUnits = new Decimal("1000").div("100")
      .minus(new Decimal("100").div("110"))
      .plus(new Decimal("500").div("121"))
    expect(benchmarkUnits.toFixed(12)).toBe(expected.benchmark.units)
    expect(benchmarkUnits.times("150").toFixed(2)).toBe(expected.benchmark.valueUSD)
  })
})
