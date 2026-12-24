# Design System Master File — LotusCare Admin & Staff Workspace

> Source of truth for `/admin/*` and `/staff/*` pages. Synthesized from the two user-supplied references:
> 1. Minimalist light SaaS analytics console (collapsible light sidebar, `⌘K` search, underline tabs, filter pill bar, hairline split KPI + line chart + ranking card).
> 2. Enterprise data table (clean header with primary blue action button, full-width bordered table card, embedded search + `Export` button, hairline vertical header dividers, pagination `< >` footer + summary total).

---

## Color Tokens

| Role | Hex | Usage |
|------|-----|-------|
| Canvas | `#FFFFFF` | Main content area, cards, table rows |
| Sidebar / Subtle Surface | `#FCFCFD` | Collapsible sidebar, table header, modal footer |
| Active Nav / Chip | `#EFEFF1` / `#F3F4F6` | Active sidebar row, neutral tags |
| Hairline Border | `#E5E7EB` | Cards, sidebar divider, inputs, buttons |
| Inner Hairline | `#F0F1F3` / `#F3F4F6` | Table column header dividers, row dividers |
| Primary Ink | `#111827` | Headings, bold entity names, primary metrics, active underline tab |
| Secondary Text | `#4B5563` | Nav items, body text |
| Muted Text | `#6B7280` | Section labels, subtitles, table headers |
| Primary Action | `#2563EB` (`hover #1D4ED8`) | Primary buttons, line chart stroke (`#3B6EE8`), focus ring |
| Positive / Safe | `#059669` (`bg #ECFDF5`, `border #D1FAE5`) | Active status, SLA safe, positive deltas |
| Warning / Pending | `#B45309` (`bg #FFFBEB`, `border #FDE68A`) | Pending approval, SLA warning |
| Danger / Critical | `#B91C1C` (`bg #FEF2F2`, `border #FECACA`) | Locked account, SLA breach, fraud alert |

## Typography

- **Font:** `Inter` (`subsets: ['latin', 'vietnamese']`) via `next/font/google` in `frontend/src/app/layout.tsx`.
- **Weights:** `400` body, `500` nav/labels/table headers, `600` headings/KPIs/entity names. Avoid heavy `font-black` / `font-extrabold`.
- **Numerals:** `tabular-nums` on all KPIs, counts, percentages, and table numeric columns.

## Shared Components (`frontend/src/components/workspace/`)

- `WorkspaceShell.tsx` — Collapsible light sidebar (`244px` ↔ `68px`), mobile drawer, `⌘K` / `Ctrl+K` command palette, grouped nav, bottom switch links & profile.
- `DataTableCard.tsx` — Embedded search bar, filter slot, CSV export (`exportRowsToCsv`), refresh button, hairline table preset (`wsTable`), `< >` pagination + summary total footer.
- `TrendChart.tsx` — Responsive SVG line chart with dashed horizontal gridlines, interactive hover crosshair/tooltip, and series toggle checkboxes.
- `ui.tsx` — `PageHeader`, `UnderlineTabs`, `SectionHeading`, `SplitAnalyticsCard`, `KpiMetric`, `RankList`, `StatusBadge`, `NoticeBanner`, `wsBtn`, `wsSelectClass`, `wsInputClass`.
- `analytics.ts` — Honest client-side aggregation helpers (`buildTicketTrend`, `groupCounts`) operating directly on real API ticket arrays.

## Anti-Patterns Avoided

- No emojis used as UI icons (Lucide SVG outline icons everywhere).
- No dark-theme subpages inside the light workspace (`reports`, `qa`, `knowledge` converted to light).
- No heavy drop shadows or glowing indigo/violet gradients.
- Visible keyboard focus states (`focus-visible:ring-2`) and `prefers-reduced-motion` support.
