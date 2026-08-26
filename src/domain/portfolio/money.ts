import Decimal from "decimal.js"

Decimal.set({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -100,
  toExpPos: 100,
})

type BrandedDecimal<Brand extends string> = Decimal & { readonly __brand: Brand }

export type Money = BrandedDecimal<"Money">
export type Price = BrandedDecimal<"Price">
export type Quantity = BrandedDecimal<"Quantity">
export type FxRate = BrandedDecimal<"FxRate">

export const FINANCIAL_SCALE = {
  money: 6,
  price: 8,
  quantity: 12,
  fxRate: 8,
  returnRate: 10,
  displayMoney: 2,
} as const

function finiteDecimal(value: Decimal.Value, label: string): Decimal {
  let decimal: Decimal

  try {
    decimal = new Decimal(value)
  } catch {
    throw new TypeError(`${label} must be a finite decimal value`)
  }

  if (!decimal.isFinite()) {
    throw new TypeError(`${label} must be a finite decimal value`)
  }

  return decimal
}

function positiveDecimal(value: Decimal.Value, label: string): Decimal {
  const decimal = finiteDecimal(value, label)

  if (!decimal.isPositive() || decimal.isZero()) {
    throw new RangeError(`${label} must be positive`)
  }

  return decimal
}

function rounded(value: Decimal.Value, scale: number, label: string): Decimal {
  return finiteDecimal(value, label).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP)
}

export function money(value: Decimal.Value): Money {
  return finiteDecimal(value, "Money") as Money
}

export function price(value: Decimal.Value): Price {
  return positiveDecimal(value, "Price") as Price
}

export function quantity(value: Decimal.Value): Quantity {
  return positiveDecimal(value, "Quantity") as Quantity
}

export function fxRate(value: Decimal.Value): FxRate {
  return positiveDecimal(value, "FX rate") as FxRate
}

export function storedMoney(value: Decimal.Value): Money {
  return rounded(value, FINANCIAL_SCALE.money, "Money") as Money
}

export function storedPrice(value: Decimal.Value): Price {
  return price(value).toDecimalPlaces(FINANCIAL_SCALE.price, Decimal.ROUND_HALF_UP) as Price
}

export function storedQuantity(value: Decimal.Value): Quantity {
  return quantity(value).toDecimalPlaces(FINANCIAL_SCALE.quantity, Decimal.ROUND_HALF_UP) as Quantity
}

export function storedFxRate(value: Decimal.Value): FxRate {
  return fxRate(value).toDecimalPlaces(FINANCIAL_SCALE.fxRate, Decimal.ROUND_HALF_UP) as FxRate
}

export function displayMoney(value: Decimal.Value): string {
  return finiteDecimal(value, "Money").toFixed(FINANCIAL_SCALE.displayMoney, Decimal.ROUND_HALF_UP)
}

export function decimalToString(value: Decimal.Value): string {
  return finiteDecimal(value, "Decimal").toFixed()
}

export type DecimalSerialized<T> =
  T extends Decimal ? string
    : T extends Date ? T
      : T extends readonly (infer Item)[] ? DecimalSerialized<Item>[]
        : T extends object ? { [Key in keyof T]: DecimalSerialized<T[Key]> }
          : T

export function serializeDecimals<T>(value: T): DecimalSerialized<T> {
  if (Decimal.isDecimal(value)) {
    return decimalToString(value as Decimal) as DecimalSerialized<T>
  }

  if (value instanceof Date) {
    return value as DecimalSerialized<T>
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeDecimals(item)) as DecimalSerialized<T>
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, serializeDecimals(item)]),
    ) as DecimalSerialized<T>
  }

  return value as DecimalSerialized<T>
}
