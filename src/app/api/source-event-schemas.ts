import Decimal from "decimal.js"
import { z } from "zod"

const validMarketDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const marketDateSchema = z.string().refine(validMarketDate, "Geçerli bir YYYY-MM-DD tarihi girin.")

const decimalString = (scale: number, allowZero: boolean) => z.string().refine((value) => {
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return false
  const fraction = value.split(".")[1]?.length ?? 0
  if (fraction > scale) return false
  const decimal = new Decimal(value)
  return decimal.isFinite() && (allowZero ? decimal.gte(0) : decimal.gt(0))
}, `Ondalık değer metin olmalı, ${scale} basamağı aşmamalı ve ${allowZero ? "negatif olmamalı" : "pozitif olmalı"}.`)

const common = {
  marketDate: marketDateSchema,
  idempotencyKey: z.string().min(16).max(128),
  notes: z.string().max(1000).optional(),
}

export const capitalFlowRequestSchema = z.strictObject({
  kind: z.enum(["DEPOSIT", "WITHDRAWAL"]),
  ...common,
  amountUSD: decimalString(6, false),
})

export const linkedInvestmentRequestSchema = z.strictObject({
  ...common,
  contributionUSD: decimalString(6, false),
  symbol: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9.^-]+$/),
  priceUSD: decimalString(8, false),
  quantity: decimalString(12, false),
  commissionUSD: decimalString(6, true),
}).superRefine((value, context) => {
  const expected = new Decimal(value.priceUSD).times(value.quantity).plus(value.commissionUSD).toDecimalPlaces(6)
  if (!expected.eq(value.contributionUSD)) {
    context.addIssue({
      code: "custom",
      path: ["contributionUSD"],
      message: "contributionUSD, priceUSD × quantity + commissionUSD değerine eşit olmalıdır.",
    })
  }
})

export const saleRequestSchema = z.strictObject({
  ...common,
  symbol: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9.^-]+$/),
  priceUSD: decimalString(8, false),
  quantity: decimalString(12, false),
  commissionUSD: decimalString(6, true),
})

export const reversalRequestSchema = z.strictObject({
  reason: z.string().trim().min(3).max(1000),
})

export const dividendRequestSchema = z.strictObject({
  ...common,
  kind: z.enum(["DRIP", "CASH"]),
  symbol: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9.^-]+$/),
  grossUSD: decimalString(6, true).optional(),
  withholdingUSD: decimalString(6, true).optional(),
  netUSD: decimalString(6, false),
  reinvestmentPriceUSD: decimalString(8, false).optional(),
  reinvestedQuantity: decimalString(12, false).optional(),
}).superRefine((value, context) => {
  if (value.grossUSD !== undefined && value.withholdingUSD !== undefined) {
    const net = new Decimal(value.grossUSD).minus(value.withholdingUSD).toDecimalPlaces(6)
    if (!net.eq(value.netUSD)) {
      context.addIssue({ code: "custom", path: ["netUSD"], message: "Net temettü brüt eksi stopaja eşit olmalıdır." })
    }
  }
  if (value.kind === "DRIP") {
    if (!value.reinvestmentPriceUSD || !value.reinvestedQuantity) {
      context.addIssue({ code: "custom", path: ["reinvestmentPriceUSD"], message: "DRIP fiyat ve adet gerektirir." })
    } else {
      const net = new Decimal(value.reinvestmentPriceUSD).times(value.reinvestedQuantity).toDecimalPlaces(6)
      if (!net.eq(value.netUSD)) {
        context.addIssue({ code: "custom", path: ["netUSD"], message: "DRIP net tutarı fiyat × adet olmalıdır." })
      }
    }
  } else if (value.reinvestmentPriceUSD !== undefined || value.reinvestedQuantity !== undefined) {
    context.addIssue({ code: "custom", path: ["kind"], message: "Nakit temettü yeniden yatırım alanları içeremez." })
  }
})
