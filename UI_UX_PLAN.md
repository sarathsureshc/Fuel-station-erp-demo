# UI_UX_PLAN.md: FuelDesk UI/UX audit and redesign plan (v2)

Status: **approved and implemented on 2026-12-07** (see PROGRESS.md). Deviations: R0 style tile skipped at the user's request to implement directly; low-traffic screens were not merged into tabs, because collapsible nav groups solved the length problem without moving features.
Date: 2026-12-06. Inputs: 26 screenshots of the current build (light/dark, 1280/768/390px, all 5 roles), WCAG contrast measured on the live tokens, and the workflows in PLAN.md.

v2 replaces the "Petrol & Brass" direction. That palette still followed a "premium SaaS" formula: dark navy, one metallic accent and big rounded cards. This version starts from how fuel stations and industrial operators actually work.

---

## 1. Who uses it, and what they need

| Person | Where | What they're doing | What the UI must do |
|---|---|---|---|
| Owner / manager | Office desk, sometimes a phone | "Is anything wrong? How much did we make?" | Show **exceptions first**, then the money. Approving something is a single action |
| Cashier | Counter, touch screen, glare, queue | Ring up fuel and shop sales quickly, with no mistakes | Big targets, few choices, an obvious total. Nothing decorative |
| Accountant | Desk, long sessions | Reconcile, post, export | Dense, ruled tables, aligned numbers, keyboard use, no chrome |
| Staff | Shared kiosk or own phone | Clock in, see roster and payslip | One screen, one action, readable at arm's length |

**Measurable targets** (checked in the QA phase):
- Approve the pending shift: ≤ 3 clicks from login.
- Fuel sale on the POS: ≤ 4 taps.
- Clock in: ≤ 2 interactions after entering the PIN.
- The manager sees every open exception without scrolling at 1280×720.

---

## 2. Audit: what's wrong now

### 2.1 Why it reads as "AI-generated"
These are the patterns a client recognises instantly. Every one of them is in the current build.

1. Equal rounded cards for everything, each with a soft shadow and an icon chip in the corner.
2. Uppercase, letter-spaced labels above every number.
3. Middot meta strings (`A · B · C`), a ▲/▼ percentage on every KPI, a translucent blurred topbar.
4. Inter as the only typeface, rainbow initials avatars and coloured pills everywhere.
5. Colour used as decoration. Almost every row has a green, red or amber chip, so nothing stands out when it really matters.
6. A marketing-style login page (headline + tick list), which an operations tool doesn't need.

### 2.2 Usability findings
| # | Finding | Severity | Fix |
|---|---|---|---|
| U1 | Alerts (low tank, unapproved shift, over-limit customer) are below the fold on the dashboard | 🔴 | An exceptions list is the first thing on the dashboard |
| U2 | Fuel colours reuse status colours (Premium = error red, Unleaded = success green) | 🔴 | New colour rules (§3.2) |
| U3 | A red "Short" label on almost every shift row, including −$2 | 🟡 | Only out-of-tolerance values get colour |
| U4 | The sidebar has 30 links, needs scrolling and causes a double scrollbar | 🔴 | 7 groups that open and close, low-traffic screens moved into tabs (~18 links) |
| U5 | POS: small tiles, empty space, cart below the fold on a phone, 30px buttons | 🔴 | Counter layout (§4) |
| U6 | "Yesterday's sales vs yesterday" comparison is meaningless | 🟡 | Compare with the same time yesterday or the same weekday last week, and say so |
| U7 | Tank % label is white on yellow/green fills, so it's unreadable | 🟡 | Labels sit outside the fill |
| U8 | Customer ageing uses five tiny coloured chips per row | 🟢 | One ageing bar per customer |
| U9 | Chart values are hover-only | 🟡 | Focusable values plus a table view |
| U10 | Phone layout: KPIs stack into one tall column, the station name is truncated | 🟡 | 2-column compact figures, shorter titles |

### 2.3 Accessibility failures (WCAG 2.1 AA)
| Element | Ratio | Needs |
|---|---|---|
| Sidebar group label | 3.26 | 4.5 |
| Success badge text | 4.47 | 4.5 |
| White text on Diesel fill (light / dark) | 2.94 / 1.53 | 4.5 |
| White text on dark Unleaded fill | 1.74 | 4.5 |
| Input border on white | 1.29 | 3.0 |
| Dark sidebar muted text | 3.42 | 4.5 |

Other gaps:
- Touch targets are under 44px.
- Tabs have no arrow-key support.
- Chart values can't be reached by keyboard.
- There is no reduced-motion rule.

### 2.4 What to keep
- The workflows and their order: open, close, approve, day close.
- The stepper, confirm dialogs, empty states, CSV/print on reports and the resource engine.
- The token architecture. A visual overhaul is mostly CSS and a few components.

---

## 3. Design concept: "Control room, ledger paper"

A fuel station is a small industrial site: underground tanks, pumps, deliveries, alarms. It also runs a cash business with ledgers.

The concept borrows from two professional traditions instead of SaaS dashboards:

1. **High-performance HMI** (the ISA-101 standard for industrial control screens).
   - The screen is calm and grey when everything is normal.
   - **Colour appears only when something is abnormal**, so an operator spots a problem in a second.
   - Normal states are shown in plain text, not green.
2. **Ledgers and station paperwork**: shift sheets, dip charts, delivery dockets.
   - Ruled tables, aligned figures, clear totals, and print that looks like a real document.

The result looks like serious equipment software. It's quieter than today's UI, and the exceptions are louder.

### 3.1 Rules (what the design commits to)
1. **Colour is information, not decoration.** If something is fine, it's grey/ink text. Red = act now. Amber = check soon. Blue = something you can click or that's selected.
2. **Rules, not boxes.** Pages are sections separated by 1px lines and white space. A bordered panel only appears where an object is distinct (a tank, a dispenser, a dialog).
3. **Small radius (4px), no shadows** except on menus and dialogs, which really float. No blur, no gradients.
4. **Numbers are the content.** Tabular figures, right-aligned, units in a lighter weight, totals ruled above.
5. **Two densities.** A "Desk" density (tables, 36px rows) and a "Counter" density for POS and Time clock (≥ 56px targets).
6. **Plain operator language.** "Approve night shift", "Order diesel", "Collect from City Cabs". No greetings, emoji, arrows in buttons or marketing copy.

### 3.2 Palette
The colours come from the site itself: concrete forecourt, asphalt, the blue "services" road sign and standard alarm colours.

| Token | Light | Dark | Use | Contrast |
|---|---|---|---|---|
| Concrete (page) | `#EDEEEB` | `#15181B` | page background | n/a |
| Paper (surface) | `#FBFBFA` | `#1C2024` | tables, panels, forms | n/a |
| Ink | `#1E2226` | `#E6E8EA` | text, figures | 15.5 / 14.5 |
| Graphite (muted) | `#5B6168` | `#9AA1A9` | labels, secondary text | 6.1 / 6.3 |
| Rule | `#D9DBD8` | `#2A2F34` | dividers (decorative) | n/a |
| Rule strong | `#8A9097` | `#6B737C`* | input and checkbox borders | 3.1 / ≥3.0* |
| Asphalt (sidebar) | `#23282D` | `#101316` | navigation rail | text 10.5, labels 5.7 |
| **Services blue** | `#1D4F91` | `#7FA8E0` | the only "brand" colour: buttons, links, focus, selection | 7.9 / 6.7 |
| Alarm red | `#B3261E` | `#F2867D` | act now: over limit, variance out of tolerance, low tank | 6.3 / 6.6 |
| Alert amber | `#8A5A00` text, `#F2B233` fill | `#F2B233` | check soon: pending approval, expiring certificate | 5.7 / 8.7 |

*Value to be confirmed in R1.

- **There is no green "success" colour.** Done/OK is shown as ink text with a check mark. Green is left free for fuel.
- **Fuel grades** are only used for small swatches, chart series and the tank fill, and always come with a text label:

| Grade | Colour | Contrast on paper |
|---|---|---|
| Unleaded | green `#3B7A4B` | 5.0 |
| Premium | plum `#7B4A93` | 6.3 |
| Diesel | slate `#46505B` | 7.9 (follows the common black diesel nozzle) |
| CNG | cyan `#1F7E99` | 4.5 |

None of them is red or amber, so a fuel can never be mistaken for an alarm.

### 3.3 Typography (Google Fonts only, allowed by AGENTS.md)
| Role | Face | Why |
|---|---|---|
| Interface and tables | **Public Sans** 400/500/600 | Neutral and very legible at 13px. Designed for government services, not trend-driven. Has tabular figures |
| Figures and page titles | **Barlow Semi Condensed** 500/600 | Based on public road signage. Narrow numerals fit dense figures and look like pump/price displays |

- **Scale:** 12 / 13 / 14 / 16 / 20 / 28 / 40 (40 only for the POS total and the dashboard's main figure).
- **Labels** are sentence case at 12px/500 in Graphite. No uppercase, no letter-spacing.

### 3.4 Icons
Vendor about 60 official **Lucide** icons (ISC licence) as static SVG paths in `js/core/icons.js`. This is not a runtime library. Icons sit next to text in navigation and buttons only, never as decoration in cards. A few domain glyphs (dispenser, tank, dip stick, delivery truck) get drawn in the same 1.5px stroke style.

---

## 4. Signature element: the forecourt diagram

The one bold thing in the product: a schematic of the station on the dashboard, like a control-room diagram.
- **Tanks:** underground cylinders with the real level.
- **Dispensers:** connected to their tanks, each showing its nozzles and today's litres, and who is on shift.
- **Abnormal state:** low level, out-of-tolerance variance or an idle pump during the shift turns the element red or amber. Everything else stays grey.
- **Clicking** a tank opens the tank detail; clicking a dispenser opens its meter history.

```
 TANKS                       DISPENSERS
 ┌───────────── T1 Unleaded 72% ─┐──┬── D1  U, P   1,240 L   Ravi
 ┌───────────── T2 Premium 64%  ─┐──┼── D2  U, P     980 L   Asha
 ┌───────────── T3 Unleaded 55% ─┐──┼── D3  D, CNG   610 L   —
 ┌──[██░░░░░░]─ T4 Diesel 20% ▲ ─┐──┴── D4  D         402 L   Joel
                  └ red: below reorder level, Order diesel
```

Nothing else in the product is decorative.

---

## 5. Screen plans

### Dashboard (manager)
```
┌ Exceptions (3) ──────────────────────────────────────────────────────┐
│ ● Night shift 05 Dec not approved        Short $15, Asha     [Approve] │
│ ● T4 Diesel at 20 %, about 1.2 days left                  [Order]    │
│ ● City Cabs Co. $2,140 over limit, invoice 34 days overdue [Collect] │
└──────────────────────────────────────────────────────────────────────┘
 Today so far        Fuel litres     Shop        Credit sales   Cash in drawer
 $12,480             8,214 L         $640        $1,980         $6,105
 +4.2 % vs same time last Friday        (one ruled strip, no cards)
┌ Forecourt diagram (§4) ──────────────────────────────────────────────┐
┌ Sales by hour, today vs last Friday ──┐ ┌ On shift now ──────────────┐
```

### Other screens
| Screen | Plan |
|---|---|
| Login | A plain sign-in panel on concrete: user list, PIN pad, Time clock link. Station name and today's prices as a small price board. The feature list is removed |
| POS (counter density) | Left: dispensers → nozzles as large buttons. Centre: amount keypad with Amount/Litres switch. Right: the ticket, with the total in 40px figures and Pay buttons. On a phone the ticket becomes a fixed bottom bar |
| Shifts | A ruled shift sheet. Variance is ink text unless out of tolerance (then red with the reason). The approve action sits in the row |
| Tanks | Large cylinder gauges. Level, ullage, days of cover and reorder line are printed beside the fill, never on it. Dip history as a ruled table |
| Customers | Balance, limit usage bar and one ageing bar per customer. "Over limit" appears only when true |
| Attendance / Roster | Codes as text (P, LT, A, L) in a grid, colour only for Late / Absent / missing clock-out. Today's column is marked |
| Payslip, invoices, statements | Typeset like printed documents: letterhead, ruled table, totals. The print stylesheet is checked |
| Reports | An index grouped by area with one line each on what it answers. Every chart has a "Table" toggle |
| All tables | 36px rows, sticky header, right-aligned figures, ink totals row, quiet hover, keyboard row focus |

### Navigation
- An **asphalt navigation rail** with 7 groups that open and close: Today, Forecourt, Stock, Customers, People, Money, Reports, plus Settings at the bottom.
- The open/closed state is remembered via `db` settings.
- The current page gets a blue left rule. Counts (e.g. 2 pending leave) are plain numbers, red only if overdue.
- Low-traffic screens become tabs of their parent page, e.g. Price history under Pricing, Expense categories under Expenses.

---

## 6. Kill list (removed during the rebuild)
- Icon chips in KPI cards, ▲/▼ on every figure, uppercase eyebrows, middot meta lines.
- Coloured initials avatars. Avatars become plain initials in a grey ring, or are removed in tables.
- The blurred translucent topbar, soft card shadows, nested cards.
- Green "success" pills (Active, Paid, Closed become plain text with a check).
- The marketing login hero and "Welcome back" toasts.
- Neon fuel colours in dark mode.

---

## 7. Implementation plan (after approval)
| Phase | What | Main files |
|---|---|---|
| **R0 Style tile** | One static page, `design/style-tile.html`: palette, type, table, buttons, exception row, forecourt diagram, POS keypad. **You approve the look here before anything else changes** | new file only |
| R1 Tokens and type | Palette (light + dark), fonts, scale, radius/shadow rules, reduced motion | `css/tokens.css`, `css/base.css`, `index.html` |
| R2 Building blocks | Figures strip, status text, buttons (Desk/Counter sizes), inputs, tables, tabs keyboard support, icons | `components/ui.js`, `components/table.js`, `components.css`, `core/icons.js` |
| R3 Shell | Asphalt rail, groups, merged screens, topbar | `shell.js`, `routes.js`, `layout.css` |
| R4 Dashboard and login | Exceptions list, figures strip, forecourt diagram | `modules/dashboard`, `modules/auth`, `css/ops.css` |
| R5 Operations | POS counter layout, tanks, shifts | `modules/pos`, `modules/tanks`, `modules/shifts` |
| R6 Back office and HR | Customers, attendance/roster, documents, reports index, chart table view | `modules/*`, `components/chart.js`, `css/hr.css`, `css/backoffice.css` |
| R7 QA | 32 routes × 5 roles, contrast re-check, 1280/768/390px, light/dark, the task targets in §1, DESIGN.md + PROGRESS.md | n/a |

Data, business rules and the seed do not change. No libraries are added. AGENTS.md is respected as written.
