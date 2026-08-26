# Research: Focused Portfolio Dashboard

## Decision 1: Preserve the current shadcn visual system

**Decision**: Keep new-york/radix, Tailwind v4 semantic tokens, Lucide, and the installed component
sources. Compose Card, Tabs, Alert, Skeleton, Badge, Dialog, Drawer, Table, Chart, and ToggleGroup;
do not reinstall or change presets.

**Rationale**: The approved A direction improves hierarchy while remaining recognizably the same
product. Reinstalling a preset would overwrite local components and create unrelated churn.

**Alternatives considered**: New design system (rejected); custom card/form markup (rejected
because accessible primitives already exist).

## Decision 2: Thin page plus focused client islands

**Decision**: Keep route composition and stable copy on the server where possible. Currency,
range, tabs, dialogs, and charts are client components. Heavy Recharts panels use dynamic imports
and are not part of the initial KPI bundle.

**Rationale**: This minimizes client serialization and bundle cost while preserving interactive
dashboard behavior.

**Alternatives considered**: One large `use client` page (current rerender/bundle problem); full
server rendering of charts (poor interaction fit).

## Decision 3: Deduplicated query hooks

**Decision**: Use the already installed TanStack Query dependency with stable keys for summary,
timeseries, dividends, and events. Independent requests begin together and invalidation is scoped
to the resources changed by an event.

**Rationale**: The current page performs coupled fetches and manual state; query deduplication and
parallel fetching eliminate waterfalls and make stale/error states explicit.

**Alternatives considered**: More manual effects (duplicates existing problems); add SWR
(unnecessary second data-fetching dependency).

## Decision 4: Server owns financial values

**Decision**: Parse feature-001 decimal strings into display-safe values at one API boundary. The UI
formats but never derives contributed capital, return, dividend totals, benchmark units, XIRR, TWR,
or FX attribution.

**Rationale**: One financial source of truth prevents drift between cards, charts, and tables.

**Alternatives considered**: Recalculate in each component (rejected); return binary floats
(precision ambiguity).

## Decision 5: Responsive information hierarchy, not table squeezing

**Decision**: Four KPI cards use four columns, then two, then one. Desktop detail tables become
labelled item cards on narrow screens. Primary filters remain visible; secondary filters move to a
Sheet or Drawer.

**Rationale**: This preserves meaning and tap targets without horizontal page overflow.

**Alternatives considered**: Horizontally scroll every table (hides relationships); remove columns
on mobile (loses critical data).

## Decision 6: Explicit asynchronous state contract

**Decision**: Each region renders one of loading, empty, fresh, stale, partial, error, or success-
after-mutation. Skeleton is used only for loading, Alert for actionable quality issues, Empty for
no data, Badge plus text for freshness.

**Rationale**: A numeric zero must never stand in for unavailable financial data.

## Decision 7: Desktop and mobile Playwright projects

**Decision**: Test Desktop Chrome and an emulated iPhone-class viewport, plus keyboard-only flows
and reduced motion.

**Rationale**: Playwright projects provide repeatable browser/device configurations and directly
cover the approved mobile requirement.

**Primary sources**:
- https://playwright.dev/docs/test-projects
- https://playwright.dev/docs/emulation

## Resolved shadcn references

The project uses the Radix-backed shadcn registry. Documentation resolved with
`npx shadcn@latest docs` on 2026-08-26:

- Card, Button, Badge, Alert, Skeleton, Tabs, Toggle Group:
  `https://ui.shadcn.com/docs/components/radix/{card|button|badge|alert|skeleton|tabs|toggle-group}`
- Dialog, Drawer, Dropdown Menu, Alert Dialog, Tooltip:
  `https://ui.shadcn.com/docs/components/radix/{dialog|drawer|dropdown-menu|alert-dialog|tooltip}`
- Field, Empty, Spinner, Input Group:
  `https://ui.shadcn.com/docs/components/radix/{field|empty|spinner|input-group}`
- Table, Chart, Separator:
  `https://ui.shadcn.com/docs/components/radix/{table|chart|separator}`
- Select:
  `https://ui.shadcn.com/docs/components/radix/select`

The corresponding example sources resolve under
`https://ui.shadcn.com/code/apps/v4/registry/bases/radix/examples/<component>-example.tsx`.
