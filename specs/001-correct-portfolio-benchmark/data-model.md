# Data Model: Correct Portfolio and Pure Benchmark

## Domain precision

| Value | Scale | Rule |
|-------|-------|------|
| USD/TRY money | 6 stored, 2 displayed | Half-up at display boundary |
| Price | 8 | Positive |
| Quantity | 12 | Positive for source events |
| FX rate | 8 | Positive |
| Return rate | 10 internal, 2 displayed | Unavailable when preconditions fail |

## CapitalFlow

- `id: string`
- `userId: string`
- `kind: DEPOSIT | WITHDRAWAL`
- `marketDate: YYYY-MM-DD`
- `amountUSD: Decimal`
- `linkedTradeId?: string`
- `notes?: string`
- `createdAt, updatedAt: instant`

Validation: amount is positive. A withdrawal cannot exceed available portfolio cash at its ordered
event boundary. A legacy BUY generates one linked DEPOSIT equal to notional plus commission.

## Trade

- `id, userId, symbol`
- `kind: BUY | SELL`
- `marketDate`, optional execution time, stable sequence
- `priceUSD, quantity, commissionUSD`
- `capitalFlowId?: string`
- `notes`, audit timestamps

Derived: BUY cash use = notional plus commission; SELL cash proceeds = notional minus commission.
A SELL consumes open lots FIFO and cannot exceed available quantity.

## DividendEvent

- `id, userId, symbol`
- `kind: DRIP | CASH`
- `marketDate`
- `grossUSD?: Decimal`
- `withholdingUSD?: Decimal`
- `netUSD: Decimal`
- `reinvestmentPriceUSD?: Decimal`
- `reinvestedQuantity?: Decimal`
- `notes`, audit timestamps

Validation: net equals gross minus withholding when both are supplied. DRIP requires price and
quantity whose product reconciles to net within the declared tolerance. CASH adds net to cash.

## MarketObservation

- `symbol, marketDate, source`
- `closeUSD?: Decimal`
- `adjustedCloseUSD?: Decimal`
- `fetchedAt: instant`
- `freshness: FRESH | STALE`

Unique identity is symbol + market date + source. Real holdings consume close; pure benchmarks
consume adjusted close.

## FxObservation

- `pair: USDTRY`, `marketDate`, `rate`, `source`, `fetchedAt`, `freshness`

## BenchmarkDefinition

- `userId, symbol, displayName, sortOrder, methodologyVersion`

## Derived states

`PortfolioAnalysis` contains positions, cash, contributed capital, commissions, dividends,
current value, simple return, XIRR, TWR, TRY attribution, and quality issues.
`BenchmarkAnalysis` contains units, external capital, fees, value, returns, effective dates, and
quality issues. Neither is a source of truth.

## Ordered state transitions

1. DEPOSIT increases external contribution and portfolio cash.
2. BUY decreases cash, creates a lot, and may consume its linked deposit.
3. DRIP creates a zero-external-capital lot and dividend income.
4. CASH dividend increases cash and dividend income.
5. SELL consumes lots and increases cash by net proceeds.
6. WITHDRAWAL decreases cash and is mirrored as an external benchmark withdrawal.
