import Decimal from "decimal.js"

export type DashboardCurrency = "USD" | "TRY"

export function formatMoney(value: string | undefined, currency: DashboardCurrency): string | undefined {
  if (value === undefined) return undefined
  const decimal = new Decimal(value).toDecimalPlaces(2)
  const [integer, fraction] = decimal.abs().toFixed(2).split(".")
  const sign = decimal.isNegative() ? "-" : ""
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, currency === "USD" ? "," : ".")
  return currency === "USD" ? `${sign}$${grouped}.${fraction}` : `${sign}₺${grouped},${fraction}`
}

export function formatSignedMoney(value: string | undefined, currency: DashboardCurrency): string | undefined {
  const formatted = formatMoney(value, currency)
  if (!formatted || new Decimal(value ?? 0).lte(0)) return formatted
  return `+${formatted}`
}

export function formatPercent(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const decimal = new Decimal(value)
  return `${decimal.gte(0) ? "+" : ""}${decimal.toFixed(2)}%`
}

export function formatMarketDate(value: string): string {
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`))
}
