# UI State Contract

## Global layout

Desktop order: header → four KPI cards → performance explorer → detail tabs → footer.
Mobile order is identical in one column. No detail table may force page-level horizontal scrolling.

## Region state matrix

| State | Required presentation | Forbidden presentation |
|-------|-----------------------|------------------------|
| Loading | shadcn Skeleton matching final geometry | Spinner replacing the whole page |
| Empty | Empty title, explanation, primary next action | Four unexplained zero metrics |
| Fresh | Value plus as-of/fetched context where relevant | Freshness hidden |
| Stale | Badge/text, observation time, refresh action | Color-only warning |
| Partial | Available values plus Alert listing missing scope | Substituted zero/cost basis |
| Error | Alert with user-safe reason and retry | Silent catch or cleared form |
| Mutation success | Sonner confirmation and scoped query refresh | Full-page reload |

## KPI cards

1. Current portfolio: current value; absolute and percentage simple gain; valuation date.
2. Net contribution: external USD contribution; commission; historical TRY return context.
3. Total dividends: lifetime net; year-to-date net; link to Dividend tab.
4. Primary benchmark: symbol; pure-alternative value/return; signed portfolio difference.

All cards use complete Card composition and semantic status variants.

## Interaction contracts

- Currency and chart-mode options use ToggleGroup with accessible labels.
- Detail navigation uses TabsList and TabsTrigger.
- Desktop event entry uses Dialog; narrow mobile entry may use Drawer. Both require title and
  description.
- Forms use FieldGroup/Field, preserve values after server failure, and expose `aria-invalid`.
- Select items are grouped. Destructive reversal uses AlertDialog.
- Charts expose a textual series summary and keyboard-accessible filters.

## Responsive breakpoints

- At 1280px: four KPI columns; chart controls inline; tables visible.
- At 768px: two KPI columns; controls may wrap; tables remain if content fits.
- At 390px: one KPI column; secondary filters in Sheet/Drawer; tables become item cards.

The contract is validated at 1440x900, 1024x768, and 390x844.
