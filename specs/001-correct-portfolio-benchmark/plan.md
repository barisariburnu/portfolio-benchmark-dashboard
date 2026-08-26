# Correct Portfolio and Pure Benchmark Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement
> this plan task-by-task. Steps are tracked in [tasks.md](tasks.md).

**Branch**: `001-correct-portfolio-benchmark` | **Date**: 2026-08-26 |
**Spec**: [spec.md](spec.md)

**Goal**: Replace the coupled transaction calculator with a deterministic, auditable engine for
real-portfolio accounting, pure total-return benchmarks, historical TRY statistics, dividends,
XIRR, and TWR.

**Architecture**: Normalize persisted rows into immutable domain events, load dated price/FX
observations through provider interfaces, and feed both into pure calculation modules. API route
handlers become thin authenticated adapters returning versioned response contracts and explicit
data-quality metadata.

**Tech Stack**: TypeScript 5, Next.js 16.1, React 19, Prisma 7.8 domain inputs, `decimal.js`,
`date-fns`, `yahoo-finance2`, Vitest, Playwright.

## Summary

Split `src/lib/portfolio-engine.ts` into focused money, lot, valuation, benchmark, return, and
dividend modules. A golden fixture locks down contribution, fee, DRIP, sale, cash, FX, XIRR, TWR,
and next-trading-day behavior. Adjusted close is used only for pure benchmark total return; raw
close values the real holdings.

## Technical Context

**Language/Version**: TypeScript 5 on Node.js 22

**Primary Dependencies**: Next.js 16.1.1, Prisma 7.8.0, decimal.js, date-fns 4,
yahoo-finance2 3.14

**Storage**: Source-event repository interface; persistence supplied by feature 002

**Testing**: Vitest unit/contract tests; Playwright only for API-to-UI smoke coverage

**Target Platform**: Dockerized Linux server and modern desktop/mobile browsers

**Project Type**: Full-stack web application with a pure domain-calculation core

**Performance Goals**: Revalue 10,000 events across 10 benchmarks and 10 years of daily
observations in under 1 second on the production host after data loading

**Constraints**: Cent-accurate displayed money, six-decimal share precision, deterministic output,
no live-provider dependency in tests, no silent price/FX fallback

**Scale/Scope**: Personal multi-user data model; current production has 32 source transactions and
two open positions, with headroom for 10,000 events per user

## Constitution Check

| Gate | Evidence before design | Post-design result |
|------|------------------------|--------------------|
| Financial results are reproducible and explained | Pure functions accept explicit events and observations | PASS: contracts include method and quality metadata |
| Source events remain distinct | Domain types separate capital flow, trade, and dividend | PASS: data model forbids DRIP-as-contribution |
| Financial work is test-first | Golden fixture and failing unit tests lead every task | PASS: quickstart has deterministic suites |
| Missing data is visible | Observation result is a tagged state, never a numeric fallback | PASS: API exposes quality issues |
| Complexity is justified | Modules split existing 900-line engine by financial responsibility | PASS: boundaries match independent formulas |

## Project Structure

### Documentation (this feature)

```text
specs/001-correct-portfolio-benchmark/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/portfolio-v2.openapi.yaml
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── domain/portfolio/
│   ├── types.ts
│   ├── money.ts
│   ├── lots.ts
│   ├── portfolio.ts
│   ├── benchmark.ts
│   ├── dividends.ts
│   ├── returns.ts
│   └── quality.ts
├── services/portfolio/
│   ├── build-portfolio-analysis.ts
│   ├── build-performance-series.ts
│   └── repositories.ts
├── lib/market-data/
│   ├── types.ts
│   └── yahoo-provider.ts
└── app/api/
    ├── portfolio/route.ts
    ├── portfolio/timeseries/route.ts
    ├── dividends/route.ts
    └── capital-flows/route.ts

tests/
├── fixtures/golden-portfolio.ts
├── unit/domain/portfolio/
├── contract/portfolio-api.test.ts
└── integration/portfolio-analysis.test.ts
```

**Structure Decision**: Preserve the single Next.js application. Introduce domain and service
folders because financial rules must be testable without route handlers, Prisma, or live providers.
The old `src/lib/portfolio-engine.ts` is removed after parity tests pass.

## Complexity Tracking

No constitution violations require exceptions.
