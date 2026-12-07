# PROGRESS.md

Status legend: ⬜ not started · 🟨 in progress · ✅ done · ⛔ blocked

## Phase overview
| Phase | Status | Notes |
|---|---|---|
| P0 Foundation | ✅ | tokens, shell, router, db, dom, format, icons, components |
| P1 Resource engine + Setup | ✅ | `components/resource.js`, Station Setup tabs |
| P2 Seed + Auth | ✅ | deterministic 30-day story, PIN login, 5 roles |
| P3 Pricing + Shifts | ✅ | open / close wizard / approve, price history |
| P4 POS | ✅ | fuel + shop, split pay, fleet credit with limit/override, receipts, void |
| P5 Wet stock | ✅ | dips, deliveries, reconciliation, tank detail |
| P6 Purchases + Inventory | ✅ | POs, receiving, supplier bills/payments, stock ledger |
| P7 Credit customers | ✅ | ledger, FIFO ageing, invoices, payments, statements |
| P8 HRMS | ✅ | roster, time clock, attendance, leave, staff sales, incentives, advances, payroll, payslips, My HR |
| P8b Expenses | ✅ | categories, recurring posting |
| P9 Accounts + Day close | ✅ | cash book, bank book, P&L, day close + lock |
| P10 Dashboard + Reports | ✅ | KPIs, charts, alerts, 27 reports (CSV + print) |
| P11 Polish + QA | ✅ | all routes × 5 roles error-free, light/dark, tablet, workflow test |
| P12 UI/UX redesign | ✅ | "Control room, ledger paper" system: see UI_UX_PLAN.md and DESIGN.md |

## Demo story built into the seed
- Today: Morning shift open; yesterday's Night shift **awaiting approval**; yesterday **not day-closed**.
- Tank **T4 Diesel at ~20 %** (low-level alert); **T2 Premium** has an out-of-tolerance variance day (−1.3 %).
- Deliveries with a 38 L and a 146 L shortage.
- **City Cabs Co.** is over its credit limit and has an overdue invoice.
- Brake fluid below reorder level; one damaged-stock adjustment.
- HR: an attendant clocked in 14 min late today, one missing clock-out yesterday, a manager-corrected timesheet, 2 pending leave requests, a roster rest-time conflict, a certificate expiring soon, and **last month's payroll paid** with payslips.

## Decisions log
| Date | Decision |
|---|---|
| 2026-12-02 | Vanilla JS ES modules, no build, localStorage via a single `db.js` |
| 2026-12-02 | Schema-driven resource engine for all master data |
| 2026-12-02 | Price changes take effect at next shift open (locked per shift) |
| 2026-12-02 | Cash book, outstanding balances, staff sales and daily timesheet summaries are derived, never stored |
| 2026-12-02 | Timesheets store raw punches only; `daySummary()` derives status/late/OT |
| 2026-12-02 | Morning dip (05:55) of D+1 is the closing stock of day D |
| 2026-12-02 | Shop `stockQty` kept as a running balance alongside `stockMoves` for fast POS |
| 2026-12-02 | Components grouped into a few files (ui, form, table, overlay, chart, widgets, resource, search) instead of one per component |
| 2026-12-02 | Per-area stylesheets: `css/ops.css`, `css/hr.css`, `css/backoffice.css` |
| 2026-12-07 | Colour only for exceptions (ISA-101 style) |
| 2026-12-07 | Palette reverted to Warm Stone / Carbon Obsidian at the user's request; the layout, type and UX redesign is kept |
| 2026-12-07 | Cash variance within `cashTolerance` (default 20, editable in Settings) is shown as a plain figure, not a "Short" label; the same rule drives the dashboard alert |
| 2026-12-07 | Shared widget styles split into `css/widgets.css` to keep files under 200 lines |

## Work log
| Date | Task | Notes |
|---|---|---|
| 2026-12-02 | Planning | Created AGENTS, PLAN, DATA_MODEL, DESIGN, PROGRESS, README |
| 2026-12-02 | Planning | Expanded staff module into full HRMS |
| 2026-12-02 | Build | Core, components, services, seed, shell, login |
| 2026-12-02 | Build | Operations, HRMS, Commercial/Back office/System modules |
| 2026-12-02 | QA | 32 routes × 5 roles with no console errors; end-to-end workflow script passes |
| 2026-12-06 | UI/UX | Refined palette to Warm Stone & Carbon Obsidian; flat architectural cards, tonal sidebar, translucent topbar, tokenized all CSS |
| 2026-12-07 | UI/UX audit | UI_UX_PLAN.md: senior audit, contrast table, design concept |
| 2026-12-07 | UI/UX redesign | Concrete/paper/asphalt palette, Public Sans + Barlow Semi Condensed, grouped collapsible nav, exceptions-first dashboard with forecourt diagram, cylinder tank gauges, POS by dispenser with keypad and mobile ticket bar, sign-in panel, chart table view, keyboard tabs/tables, ageing bars, sentence case and no middots; 32 routes × 5 roles error-free |
| 2026-12-07 | Settings | Cash variance tolerance editable in Settings → General → Operations; dashboard "Cash short" alert now uses the same tolerance |
| 2026-12-07 | Docs + review | USER_GUIDE.md (what, why, who, how for every screen; routines; demo script; FAQ; glossary). Review: 32 routes × 5 roles error-free, E2E flow passes |
| 2026-12-07 | Rule fixes | No component imports `db` (fuelChip/tankGauge/docShell take records; form refs via `setRefSource`; resource engine and search moved to `js/modules/shared/`); ~60 static inline styles replaced by token-based utilities in base.css; seed POS sales split into `seed/pos-sales.js`; SCHEMA_VERSION 2 with `db.migrate()` (cashTolerance), also run on backup import; roster no longer prints "null" when a week has no issues |
| 2026-12-07 | Docs | Illustrated user manual: docs/manual (HTML + 35 screenshots), printed to docs/FuelDesk-User-Manual.pdf (31 pages, A4); fixed near-invisible title on the time clock kiosk |
| 2026-12-07 | Docs | Manual appendix C: demo sign-in PINs and all 12 employee time clock PINs (now 33 pages) |
| 2026-12-07 | Localisation | Indian rupees: ₹ symbol, en-IN grouping, lakh/crore compact figures, amounts in words in rupees and paise; demo data rescaled to rupee prices and salaries; schema 3 reseeds old dollar demo data once; POS amount sales now charge exactly the amount typed; manual screenshots retaken |

## Known limitations (acceptable for a demo)
- Hourly sales charts count POS receipts only; cash fuel without a receipt is only known from meter readings.
- Today's fuel figures for the open shift are a labelled live estimate.
- P&L fuel COGS uses current weighted-average cost; payroll is spread evenly across the month.
- Purchase orders receive in full (no partial receipts).
- Data lives in one browser. Demo history is generated relative to the first-load date, so use **Settings → Reset demo data** before a client demo to refresh "today".
