import Decimal from "decimal.js"

export function formatMoney(value?: string): string | undefined {
  if (value === undefined) return undefined
  const decimal = new Decimal(value).toDecimalPlaces(2)
  const [integer, fraction] = decimal.abs().toFixed(2).split(".")
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return `${decimal.isNegative() ? "-" : ""}$${grouped}.${fraction}`
}

export function formatSignedMoney(value?: string): string | undefined {
  const formatted = formatMoney(value)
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
