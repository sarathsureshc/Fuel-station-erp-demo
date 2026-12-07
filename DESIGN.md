# DESIGN.md — FuelDesk UI design system

## 1. Principles
1. **Numbers first.** An operator scans figures all day, so use tabular numerals, right-aligned amounts and clear totals.
2. **Calm, dense, readable.** Neutral surfaces; color is reserved for meaning (fuel type, status, action).
3. **One pattern per job.** A list is always a table, an edit is always a drawer, a destructive action is always a confirm modal.
4. **Fast on the forecourt.** POS and shift close are touch-friendly (44px targets) and keyboard-friendly.

**Visual identity:** *Warm Stone & Carbon Obsidian* — crisp alabaster/stone surfaces (`#F7F7F5` / `#FFFFFF`) with a tonal stone sidebar in light mode, true neutral carbon (`#0B0C0E` / `#131417`) in dark mode, deep obsidian primary actions (`#18181B` / `#FAFAFA`), and *petrol teal* (`#0F6B5E` / `#2DD4BF`) + *copper amber* (`#C85A17` / `#F59E0B`) accents.

## 2. Color tokens (`css/tokens.css`)

### Light (default)
| Token | Value | Use |
|---|---|---|
| `--bg` | `#F7F7F5` | app background |
| `--surface` | `#FFFFFF` | cards, tables, drawers |
| `--surface-2` | `#F0EFEA` | table header, input bg, hover |
| `--border` | `#E4E3DD` | hairline dividers, inputs |
| `--text` | `#141413` | primary text |
| `--text-muted` | `#6B6A65` | labels, secondary |
| `--primary` | `#18181B` | primary buttons, active states |
| `--primary-hover` | `#2E2E33` | |
| `--primary-soft` | `#ECECE9` | selected rows, chips |
| `--accent` | `#0F6B5E` | brand accent, active nav icon, links |
| `--accent-soft` | `#E5F3F0` | |
| `--success` / `--success-soft` | `#15803D` / `#E5F6EC` | closed, paid, OK |
| `--warning` / `--warning-soft` | `#B45309` / `#FDF1DF` | pending, low stock |
| `--danger` / `--danger-soft` | `#C81E1E` / `#FCE8E8` | short, overdue, void |
| `--info` / `--info-soft` | `#0369A1` / `#E5F2FA` | open, info |
| `--sidebar-bg` | `#F0EFEA` | tonal sidebar |
| `--sidebar-text` | `#52524E` | |
| `--sidebar-active` | `#141413` on `#FFFFFF` | |

### Dark
| Token | Value |
|---|---|
| `--bg` | `#0B0C0E` |
| `--surface` | `#131417` |
| `--surface-2` | `#1B1D21` |
| `--border` | `#26282E` |
| `--text` | `#F4F4F5` |
| `--text-muted` | `#94969E` |
| `--primary` / hover / soft | `#FAFAFA` / `#E4E4E7` / `#27272A` |
| `--accent` / soft | `#2DD4BF` / `#112A27` |
| `--success` / soft | `#4ADE80` / `#0F291A` |
| `--warning` / soft | `#FBBF24` / `#2D220A` |
| `--danger` / soft | `#F87171` / `#311315` |
| `--info` / soft | `#38BDF8` / `#0E2636` |
| `--sidebar-bg` | `#0F1013` |

The theme is set with `data-theme="light|dark"` on `<html>`; "system" follows `prefers-color-scheme`.

### Fuel colors (consistent in every chart, gauge, chip and nozzle)
| Token | Light | Dark | Product |
|---|---|---|---|
| `--fuel-unleaded` | `#16A34A` | `#4ADE80` | Unleaded 91 |
| `--fuel-premium` | `#DC2626` | `#F87171` | Premium 95 |
| `--fuel-diesel` | `#CA8A04` | `#FACC15` | Diesel |
| `--fuel-cng` | `#2563EB` | `#60A5FA` | CNG |
| `--fuel-other` | `#7C3AED` | `#A78BFA` | other / lubes |

### Chart series order (non-fuel)
`--primary`, `--accent`, `#0D9488` teal, `#7C3AED` violet, `#DB2777` pink, `--text-muted`.

### Status → badge map
| Status | Badge |
|---|---|
| open, draft | info |
| pending, partial, low | warning |
| closed, paid, received, OK | success |
| void, overdue, short, over-limit, out-of-tolerance | danger |
| excess | accent |

### Attendance codes (roster, attendance grid, timesheets)
Each code is a small square chip with a letter, so the meaning never depends on color alone.
| Code | Meaning | Tone |
|---|---|---|
| P | Present | success |
| LT | Late | warning |
| H | Half-day | warning (outline) |
| A | Absent | danger |
| L | Leave | info |
| HOL | Holiday | accent |
| WO | Weekly off | neutral (`--surface-2`, muted text) |
| OT | Overtime marker (small dot on the cell) | primary |

### Roster shift colors
Morning `#0EA5E9` (sky), Evening `#8B5CF6` (violet), Night `#334155` (slate; `#94A3B8` in dark), Off = neutral. The cell has a soft tinted background, a left color bar and the time label.

## 3. Typography
- Font: **Inter** (400, 500, 600, 700), fallback `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- All numbers: `font-variant-numeric: tabular-nums;`
- Base size 14px for a dense ERP (POS uses 16px).

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `--fs-xs` | 12 / 16 | 500 | badges, captions |
| `--fs-sm` | 13 / 18 | 400 | table cells, labels |
| `--fs-md` | 14 / 20 | 400 | body |
| `--fs-lg` | 16 / 24 | 600 | card titles |
| `--fs-xl` | 20 / 28 | 600 | page title |
| `--fs-2xl` | 28 / 34 | 700 | KPI value |

## 4. Spacing, radius, elevation
- Spacing scale (4px grid): `--sp-1:4px --sp-2:8px --sp-3:12px --sp-4:16px --sp-5:20px --sp-6:24px --sp-8:32px`
- Radius: `--r-sm:6px` (inputs, buttons), `--r-md:10px` (cards), `--r-lg:14px` (drawer, modal), `--r-pill:999px`
- Shadow: `--shadow-1: 0 1px 2px rgba(15,27,42,.06)` (cards), `--shadow-2: 0 8px 24px rgba(15,27,42,.12)` (drawer, modal, menu)
- Motion: 150ms ease-out for hover, 200ms for drawer slide; respect `prefers-reduced-motion`.

## 5. Layout
```
┌──────────┬──────────────────────────────────────────────────────┐
│  LOGO    │ ☰  Station name   ● Shift SH-0088 open  🔍  ☀/☾  👤 ▾ │ topbar 56px
│──────────┼──────────────────────────────────────────────────────│
│ Dashboard│ Page title                       [Export] [+ New]    │ page header
│ POS      │ breadcrumb                                           │
│ Shifts   │ ┌ filters / search ─────────────────────────────────┐│
│ Tanks    │ └───────────────────────────────────────────────────┘│
│ Sales    │ ┌ KPI ┐┌ KPI ┐┌ KPI ┐┌ KPI ┐                         │
│ Purchases│ └─────┘└─────┘└─────┘└─────┘                         │
│ Customers│ ┌ Table / content card ─────────────────────────────┐│
│ Staff    │ │                                                   ││
│ Expenses │ └───────────────────────────────────────────────────┘│
│ Accounts │                                                      │
│ Reports  │                                                      │
│ Settings │                                                      │
└──────────┴──────────────────────────────────────────────────────┘
 sidebar 240px (64px collapsed)       content padding 24px
```
- Nav groups: **Operations** (Dashboard, POS, Shifts, Tanks), **Commercial** (Sales, Customers, Purchases, Inventory), **HR** (Employees, Roster, Attendance, Leave, Staff Sales, Payroll), **Back office** (Expenses, Accounts), **Insight** (Reports), **System** (Setup, Settings). Every user also gets **My HR** in the user menu, and a **Time Clock** button in the topbar.
- Grid: 12 columns, 24px gap; KPI rows `repeat(auto-fit, minmax(200px, 1fr))`.
- Breakpoints: `≥1280` full · `1024–1279` collapsed sidebar · `768–1023` sidebar drawer, 2-col KPIs · `<768` single column, tables scroll horizontally, POS stacks.

## 6. Components (all in `js/components/`)
| Component | API (sketch) | Notes |
|---|---|---|
| `button` | `button({ label, icon, variant: 'primary'\|'secondary'\|'ghost'\|'danger', size, onClick })` | 36px height (44px in POS) |
| `field` | `field({ key, label, type, options, required, hint, error })` | text, number, select, date, datetime, textarea, checkbox, money (with currency prefix) |
| `form` | `form({ fields, values, onSubmit })`, returns `{ el, getValues, validate }` | 2-col grid on wide drawers |
| `table` | `table({ columns, rows, onRowClick, empty, footer })` | sticky header, sort, zebra-free, hover row, right-aligned numbers, totals footer, pagination 25/50/100 |
| `filter-bar` | `filterBar({ search, filters, dateRange, onChange })` | sits above tables |
| `page-header` | `pageHeader({ title, crumbs, actions })` | |
| `card` | `card({ title, actions, body })` | |
| `kpi` | `kpi({ label, value, delta, icon, tone })` | value `--fs-2xl`, delta ▲ green / ▼ red |
| `badge` | `badge(text, tone)` | pill, `--fs-xs`, soft bg + strong text |
| `drawer` | `openDrawer({ title, body, actions })` | right side, 480px (720px wide variant), Esc closes |
| `modal` | `confirm({ title, message, danger })`, returns a Promise<bool> | |
| `toast` | `toast(msg, tone)` | bottom-right, 3s, stacked |
| `tabs` | `tabs({ items, active, onChange })` | underline style, accent indicator |
| `empty-state` | `emptyState({ icon, title, text, action })` | |
| `chart` | `barChart / lineChart / donutChart({ series, labels })` | SVG, tooltips, uses fuel tokens |
| `tank-gauge` | `tankGauge({ product, litres, capacity, lowPct })` | vertical tank, fuel-colored fill, a dashed low-level line turns the label danger |
| `stat-list` | `statList([{ label, value }])` | key-value summaries (shift totals) |
| `grid-calendar` | `gridCalendar({ rows, days, renderCell, onCellClick })` | shared by roster, attendance register and leave calendar |
| `code-chip` | `codeChip(code)` | attendance codes P/A/L… |
| `time-bar` | `timeBar({ scheduled, actual, breaks })` | scheduled vs actual timeline |
| `pin-pad` | `pinPad({ length, onComplete })` | login and time clock |
| `stepper` | `stepper({ steps, active })` | close shift, payroll run |
| `avatar` | `avatar(name)` | initials, color hashed from name |
| `resource-page` | from `defineResource` config | composes the components above |

### Component styling rules
- Inputs: 36px, `--surface` bg, 1px `--border`, focus ring `0 0 0 3px var(--primary-soft)` + border `--primary`.
- Errors: red text under the field, border `--danger`.
- Tables: header `--surface-2`, `--fs-xs` uppercase muted labels, 44px rows, 1px row dividers.
- Amounts: negative values in `--danger` with a minus sign (never parentheses).
- Disabled/locked: 60% opacity plus a lock icon and tooltip "Day closed".

## 7. Key screens
- **Login:** centered card on a `--sidebar-bg` gradient backdrop, user tiles (avatar initials, role chip), PIN pad.
- **Dashboard:** KPI row → (tank gauges card | active shift card) → (sales chart 2/3 | payment donut 1/3) → alerts + recent sales.
- **POS:** left 2/3 is the product or nozzle grid (big tiles with a fuel-colored top border); right 1/3 is the cart and totals, with payment buttons (Cash, Card, Mobile, Credit) as large color-neutral tiles. The amount/litres keypad is shown in a numeric pad.
- **Close shift:** stepper (Readings → Payments → Cash count → Review). Readings table per nozzle with live litres and amount; denomination counter; review shows expected vs counted with a big short/excess badge.
- **Tank detail:** gauge on the left; on the right, tabs for Dips | Receipts | Reconciliation with a variance chart and a tolerance band.
- **Reports:** left list of reports, right is the filter bar plus table plus export/print actions.

### HR screens
- **Employee profile:** header card (initials avatar, name, code, designation chip, status badge, phone) and quick stats (this month: days present, late count, OT hours, sales, net pay last month). Below it, tabs: Overview | Timings | Attendance | Sales | Leave | Advances | Payslips.
- **Roster planner:** week picker plus toolbar (Copy last week, Fill pattern, Clear, Publish). Sticky first column with employee names, 7 day columns, and a per-row total-hours column. Click a cell to get a popover with the template and post. Conflict cells get a danger outline and a warning icon with a tooltip. A coverage row at the bottom shows staff per shift per day.
- **Time clock kiosk:** full screen, dark `--sidebar-bg` backdrop, large live clock (48px) and date, PIN pad (64px keys). After the PIN it shows the employee name and today's roster with four large action buttons (In / Break / Back / Out), only valid ones enabled. A success toast reads "Clocked in 06:12 · 2 min early".
- **Attendance board (today):** KPI row (On duty, Late, Absent, On leave, Not yet in) and a card grid of employees with status chip, in-time and current post.
- **Attendance register (month):** employees × days grid of code chips, with totals columns (P, A, L, LT, OT h). Click a cell to open the timesheet drawer.
- **Timesheet drawer:** scheduled vs actual timeline bar (scheduled = outlined, actual = filled, late and OT segments in warning and primary), punches list, and a correct form with a required reason.
- **Leave:** requests table with Approve/Reject inline buttons, balance cards per type, and a month calendar with chips.
- **Staff sales:** date picker plus leaderboard table (rank, employee, litres by fuel as small fuel-colored bars, amount, transactions, sales/hour, short/excess badge) and a trend line chart for the selected employee.
- **Payroll run:** stepper (Attendance → Earnings → Deductions → Review → Pay). A wide table with one row per employee, totals footer and a status chip. Click a row to open the payslip preview drawer. The Approve button sits in a sticky footer.
- **Payslip (print):** station header, employee block, attendance summary, two-column Earnings | Deductions, big net pay and net in words, signature lines.

## 8. Iconography
Lucide-style outline icons, 1.75px stroke, 18px in nav and buttons, 24px in KPIs. Key icons: `fuel` (pump), `cylinder` (tank), `gauge`, `clock` (shift), `receipt`, `truck` (delivery), `users`, `wallet`, `landmark` (bank), `bar-chart`, `settings`, `lock`, `alert-triangle`.

## 9. Accessibility
- Text contrast ≥ 4.5:1 (checked for both themes); status is never shown by color alone (always a label or icon).
- Focus visible everywhere (`:focus-visible` ring). Drawers and modals trap focus and restore it on close.
- Every input has a `<label>`; tables use `<th scope>`; charts have an `aria-label` summary plus a hidden data table.
- Keyboard: `Ctrl+K` search, `N` new record on list pages, `Esc` closes overlays, `F2` jumps to POS.

## 10. Print
`print.css` hides the shell. Receipts use an 80mm layout; invoices, statements and reports use A4 with the station header, page totals and a footer with the print time.
