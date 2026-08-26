# Focused Portfolio Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement
> this plan task-by-task. Steps are tracked in [tasks.md](tasks.md).

**Branch**: `003-focused-portfolio-dashboard` | **Date**: 2026-08-26 |
**Spec**: [spec.md](spec.md)

**Goal**: Deliver the approved A — Focused Overview with trustworthy headline metrics, dividend
income, pure benchmark exploration, clear data quality, responsive layouts, and efficient USD
event entry.

**Architecture**: Keep the App Router page thin and compose focused client islands for filters,
charts, tabs, and forms. A typed query layer consumes feature-001 decimal-string contracts,
normalizes loading/empty/stale/partial/error states, and avoids duplicated requests. Heavy Recharts
views load dynamically; accessible shadcn primitives retain the current visual language.

**Tech Stack**: Next.js 16.1, React 19, TypeScript 5, Tailwind CSS 4, shadcn new-york/radix,
TanStack Query 5, Recharts 2.15, Lucide, Vitest/Testing Library, Playwright.

## Summary

Refactor the monolithic `src/app/page.tsx` into a dashboard shell, four-card KPI grid,
performance explorer, tab-specific panels, shared quality states, and event-entry flows. Use
semantic tokens, shadcn Card/Tabs/Alert/Skeleton/Badge/Dialog/Drawer/Table/ToggleGroup, and
desktop/mobile Playwright projects. The dashboard never recomputes financial logic locally.

## Technical Context

**Language/Version**: TypeScript 5, React 19, Next.js 16.1.1

**Primary Dependencies**: Existing shadcn/radix components, TanStack Query 5.82, Recharts 2.15,
Lucide 0.525, date-fns 4

**Storage**: No new UI storage; server data comes from feature-001/002 APIs

**Testing**: Vitest + Testing Library for view states; Playwright desktop and mobile projects

**Target Platform**: Modern desktop browsers and 390px-or-wider mobile browsers

**Project Type**: Responsive authenticated Next.js dashboard

**Performance Goals**: Headline skeletons render immediately; cached summary becomes readable in
under 1 second; interaction remains responsive with 3,000 chart points before downsampling

**Constraints**: Turkish-first copy, no page-level mobile overflow, no client-side financial
recalculation, every status communicated without color alone

**Scale/Scope**: One dashboard route, five detail tabs, four event-entry types, up to ten benchmark
series

## Constitution Check

| Gate | Evidence before design | Post-design result |
|------|------------------------|--------------------|
| Financial meaning remains server-owned | UI consumes decimal-string contract | PASS: no formula duplicated in components |
| Data quality is visible | Shared tagged state and quality callouts | PASS: contract covers every async region |
| Existing visual language is preserved | Installed shadcn new-york/radix and semantic tokens reused | PASS: no preset replacement |
| User flow is responsive and accessible | Keyboard, mobile, reduced-motion criteria | PASS: Playwright projects and view-state tests |
| Complexity is controlled | Monolith split by dashboard responsibility | PASS: no global state framework added |

## Project Structure

### Documentation (this feature)

```text
specs/003-focused-portfolio-dashboard/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/ui-state-contract.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── app/page.tsx
├── components/dashboard/
│   ├── dashboard-shell.tsx
│   ├── dashboard-header.tsx
│   ├── currency-toggle.tsx
│   ├── kpi-grid.tsx
│   ├── metric-card.tsx
│   ├── performance-explorer.tsx
│   ├── overview-panel.tsx
│   ├── assets-panel.tsx
│   ├── dividends-panel.tsx
│   ├── benchmarks-panel.tsx
│   ├── transactions-panel.tsx
│   ├── quality-alert.tsx
│   └── dashboard-skeleton.tsx
├── components/events/
│   ├── event-dialog.tsx
│   ├── investment-form.tsx
│   ├── dividend-form.tsx
│   ├── sale-form.tsx
│   └── withdrawal-form.tsx
├── hooks/
│   ├── use-portfolio-analysis.ts
│   ├── use-portfolio-timeseries.ts
│   └── use-dashboard-filters.ts
└── lib/api/
    ├── client.ts
    └── portfolio-contract.ts

tests/
├── components/dashboard/
├── components/events/
└── e2e/
    ├── dashboard-desktop.spec.ts
    ├── dashboard-mobile.spec.ts
    └── event-entry.spec.ts
```

**Structure Decision**: Preserve the existing route and UI library. Components split by visible
responsibility, query hooks split by independently refreshing resource, and the financial API
contract is centralized in one parser.

## Complexity Tracking

No constitution violations require exceptions.
