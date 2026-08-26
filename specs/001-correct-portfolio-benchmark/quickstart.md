# Quickstart Validation: Correct Portfolio and Pure Benchmark

## Prerequisites

- Node.js 22 and project dependencies installed
- Deterministic fixture data from `tests/fixtures/golden-portfolio.ts`
- No live market-data credentials or network access

## Validation sequence

1. Run `npm run test:unit -- tests/unit/domain/portfolio`.
   Expected: money, lots, dividends, effective dates, benchmark, XIRR, and TWR tests pass.
2. Run `npm run test:contract -- tests/contract/portfolio-api.test.ts`.
   Expected: every response matches
   [portfolio-v2.openapi.yaml](contracts/portfolio-v2.openapi.yaml), including decimal strings and
   quality metadata.
3. Run `npm run test:integration -- tests/integration/portfolio-analysis.test.ts`.
   Expected: the golden fixture matches every USD/TRY cent, six-decimal quantity, dividend
   breakdown, and benchmark result.
4. Run `npm run typecheck && npm run lint && npm run build`.
   Expected: all commands exit zero.

## Golden assertions

- BUY contribution = notional + commission; invested units exclude commission.
- DRIP changes real shares and income but not external capital or any pure benchmark.
- Cash dividend changes real cash and income but not any pure benchmark.
- SELL changes real lots/cash but not benchmark; WITHDRAWAL changes both external cash paths.
- Non-trading-day contribution uses the first subsequent adjusted-close observation.
- Historical TRY contribution differs from conversion at the current USD/TRY rate.
- Dividend lifetime, year-to-date, symbol, and type breakdowns reconcile exactly.
- Repeating the run yields identical serialized rounded output.
