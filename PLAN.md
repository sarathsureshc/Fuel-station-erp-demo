# PLAN.md — FuelDesk: Fuel Station ERP (Frontend Demo)

## 1. Goal
A realistic, click-through ERP for a single fuel station that runs entirely in the browser. It covers daily operations (shifts, pumps, sales), wet-stock control (tanks, dips, deliveries), the shop, credit customers, purchases, a full **HRMS** (rosters, daily work timings, attendance, leave, staff sales performance, salary and payroll), expenses, cash/bank and reports.

**Audience:** prospective clients and stakeholders watching a demo.
**Success means:** a first load shows 30 days of believable history, every core workflow can be completed end-to-end, and nothing needs a server.

### Non-goals
- Real authentication or security (demo PIN login only)
- Multi-station / multi-tenant sync
- Hardware integration (pump controllers, ATG probes, fiscal printers)
- Full double-entry accounting (we keep a simplified cash book and ledgers)
- Temperature/density volume correction (density is recorded for information only)

---

## 2. Tech decisions
| Topic | Decision | Why |
|---|---|---|
| Framework | None. Vanilla JS ES modules | Minimal, readable, no build step |
| Routing | Hash router (`#/shifts/SH-0012`) | Works on any static host |
| Storage | `localStorage`, one key per collection, `fd:v1:<collection>` | Simple, synchronous, plenty for demo volumes (< 5 MB) |
| State | Read from `db` on render; `db` emits `change` events | No state library needed |
| Charts | Own tiny SVG chart component (bar, line, donut) | No dependency |
| Icons | Inline SVG strings in `js/core/icons.js` (Lucide-style, 24px stroke) | No icon font |
| Printing | `@media print` stylesheet + `window.print()` | Receipts, invoices, reports |
| Export | CSV per table, JSON full backup / restore | Portable demo data |
| Hosting | Any static host (GitHub Pages, Netlify, local `npx serve`) | Serverless |

---

## 3. Architecture

```
index.html
  └─ js/app.js            bootstrap: theme, seed-if-empty, login, router start
       ├─ core/            framework-free plumbing
       │   ├─ db.js        CRUD over localStorage, events, numbering, audit, migrations
       │   ├─ router.js    hash routes → page render(el, params)
       │   ├─ dom.js       h(tag, props, ...children), qs, clear, escape
       │   ├─ format.js    money, qty, date, percent (uses settings)
       │   ├─ auth.js      current user, role checks (can(perm))
       │   ├─ icons.js     SVG strings
       │   └─ csv.js       toCSV, download
       ├─ components/      reusable UI (no data access)
       ├─ services/        business logic (no DOM)
       ├─ modules/         screens, one folder per feature
       ├─ routes.js        route table: path, page, title, icon, roles, nav group
       └─ seed/            demo data generator
```

**Data flow:** page → service (validate + compute) → `db` → `change` event → page re-renders the affected part.

### Resource engine (the main reuse mechanism)
Most master data is plain CRUD, so one config drives the list, the filters, the form and validation:

```js
export default defineResource({
  name: 'tanks', title: 'Tanks', collection: 'tanks', icon: 'cylinder',
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'productId', label: 'Product', ref: 'products' },
    { key: 'capacity', label: 'Capacity (L)', format: 'qty', align: 'right' },
  ],
  fields: [
    { key: 'code', label: 'Code', required: true },
    { key: 'productId', label: 'Product', type: 'select', ref: 'products', required: true },
    { key: 'capacity', label: 'Capacity (L)', type: 'number', min: 1, required: true },
  ],
  filters: ['productId'], search: ['code'],
  permissions: { view: 'setup.view', edit: 'setup.edit' },
});
```
`modules/shared/resource.js#resourceView` turns this into: a card with a search/filter bar, a data table (sort, paginate, CSV export), a drawer form (create/edit) and a delete confirm.

---

## 4. Folder structure
```
/
├─ index.html
├─ AGENTS.md  PLAN.md  DESIGN.md  DATA_MODEL.md  PROGRESS.md  README.md
├─ css/
│  ├─ tokens.css        colors, type, spacing, radius, shadow (light + dark)
│  ├─ base.css          reset, typography, focus, utilities
│  ├─ layout.css        app shell: sidebar, topbar, content, grid
│  ├─ components.css    buttons, inputs, table, card, badge, drawer, modal, toast, tabs
│  └─ print.css
├─ js/
│  ├─ app.js  routes.js
│  ├─ core/        db.js router.js dom.js format.js auth.js icons.js csv.js
│  ├─ components/  ui.js (button, badge, card, kpi, page header, tabs, avatar, chips, stepper…)
│  │               form.js table.js overlay.js (drawer, modal, toast, print) chart.js
│  │               widgets.js (tank gauge, filter bar, pin pad, time bar, doc shell)
│  ├─ services/    calc.js shift.js sales.js stock.js tank.js purchase.js
│  │               credit.js cashbook.js day-close.js reports.js alerts.js
│  │               hr/ roster.js timesheet.js leave.js performance.js payroll.js
│  ├─ modules/
│  │   shared/ resource.js (defineResource + resourceView) search.js (global search)
│  │   dashboard/ setup/ pricing/ shifts/ pos/ tanks/ purchases/ inventory/
│  │   customers/ expenses/ accounts/ reports/ settings/ auth/
│  │   hr/ employees/ roster/ time-clock/ timesheets/ leave/ performance/
│  │       payroll/ my-hr/
│  └─ seed/        seed.js generator.js random.js (seeded PRNG for repeatable history)
└─ assets/         logo.svg favicon.svg
```

---

## 5. Feature modules

### 5.1 Auth and roles (demo)
- Login screen: pick a user card and enter a 4-digit PIN (seeded, shown on screen as a demo hint).
- Roles: Admin, Manager, Cashier, Accountant, **Staff** (self-service only). Every user links to an employee record.
- Role switcher in the topbar user menu for fast demoing.
- `can(permission)` hides nav items and action buttons and guards routes.

### 5.2 Dashboard
- KPI cards: Today's sales (amount), litres sold by fuel, shop sales, cash in hand, credit outstanding, gross margin.
- Tank gauges: fill %, litres, days-of-cover, low-level warning.
- Charts: sales over the last 14 days (stacked bar by fuel), payment-mode split (donut), hourly sales today (line).
- Active shift panel: attendants, nozzles, running litres.
- Alerts list: low tank, dip variance beyond tolerance, customer over credit limit, low shop stock, pending day close, cash variance.
- Quick actions: Open shift, New sale, Record dip, Receive fuel.

### 5.3 Station setup (resource engine)
- **Station profile:** name, address, tax ID, logo, currency, tax rates (in Settings).
- **Products:** fuel and non-fuel (lubricants, shop items); category, unit, color (fuels), tax rate, cost and price, reorder level.
- **Tanks:** code, product, capacity, safe-fill %, low-level %, calibration chart (dip mm → litres).
- **Dispensers and nozzles:** dispenser code, nozzle no., linked tank (gives product), current totaliser reading, status.
- **Payment methods:** Cash, Card, Mobile/UPI, Credit (account), Fleet card; enable or disable each.

### 5.4 Fuel pricing
- Price list per fuel with *effective from* date and time, history timeline, who changed it.
- A price change applies from the **next shift opened**. A running shift keeps its locked price, so readings stay consistent.
- Price-change log appears in reports.

### 5.5 Shift management (the core daily workflow)
1. **Open shift:** choose shift template (Morning / Evening / Night), assign attendants to nozzles, opening meter readings are pre-filled from the last closing (editable with a reason), opening cash float. Prices lock.
2. **During shift:** POS sales, credit sales, expenses from till, cash drops (safe deposits).
3. **Close shift:** enter closing meter readings and test litres (pumped back to tank), so litres = closing − opening − test. Amount = litres × locked price. Enter non-cash totals (card, mobile, credit via slips, auto-summed from POS where recorded). Count cash with a denomination counter.
4. **Settlement:** expected cash vs counted cash gives a **short/excess** per attendant. The manager approves and the shift becomes read-only, with a snapshot stored.
5. Shift report (printable). Shift list with status chips: Open, Pending approval, Closed.

### 5.6 POS / Sales
- One fast screen: tabs **Fuel** | **Shop**.
- Fuel sale: choose nozzle, then enter by amount **or** litres (the other auto-calculates), choose payment method.
- Credit sale: choose customer, then vehicle, enter odometer (optional) and driver; checks credit limit (block, or manager override with a reason).
- Shop sale: product grid with search and category chips, cart, qty +/-, discount, then payment.
- Split payment (e.g., part cash, part card).
- Receipt preview, print, and void (manager only, with a reason; it appears in the audit log).
- Sales history list with filters (date, shift, method, customer).

### 5.7 Tank and wet-stock management
- **Dip readings:** tank, dip in mm, then litres via the calibration chart (linear interpolation), water level, time, recorded by.
- **Fuel receipts (deliveries):** supplier, invoice no., tanker no., invoiced litres, dip before and after, sales during decantation, giving received litres and a **short/excess receipt**. Updates the product's weighted average cost.
- **Reconciliation (daily per tank):**
  `Book closing = Opening dip + Receipts − Meter sales`
  `Variance = Physical closing dip − Book closing`; `Variance % = Variance / Meter sales × 100`.
  Flags when outside tolerance (default ±0.5 %).
- Tank detail page: gauge, last dips, 30-day variance chart, receipts history.

### 5.8 Purchases and suppliers
- Suppliers (resource): name, contact, tax ID, payment terms, opening balance.
- Purchase orders: draft → sent → received (partially or fully) → closed.
- Goods receipt: fuel goes to a tank receipt (5.7); shop items go to stock-in.
- Supplier bills and payments; supplier outstanding and statement.

### 5.9 Shop / lubricant inventory
- Stock levels per product, reorder alerts, stock value (WAC).
- Stock movements ledger: purchase, sale, adjustment, damage, return.
- Stock adjustment with a reason (stock count).

### 5.10 Customers, credit and fleet
- Customers (resource): type (individual, company, fleet), credit limit, payment terms, tax ID.
- Vehicles per customer: plate no., fuel type, monthly limit (optional).
- Credit sales feed the customer ledger. **Periodic invoice** (e.g., fortnightly) groups unbilled credit sales.
- Receive payments (cash, cheque, bank transfer) and allocate them to invoices.
- Statement (printable), ageing buckets 0–30 / 31–60 / 61–90 / 90+.
- Over-limit and overdue badges.

### 5.11 HRMS: staff, work timings, sales performance and salary
The HR area has its own nav group with eight screens. Every HR figure links back to real operations data. Shift assignments drive the roster, shift readings and POS sales drive staff performance, and cash short/excess flows into payroll deductions.

**a) Employee master (resource + profile page)**
- Personal: name, photo initials, phone, address, date of birth, emergency contact, national ID no.
- Job: employee code, designation (Attendant, Cashier, Supervisor, Manager, Helper, Security, Accountant), department (Forecourt, Shop, Office), join date, employment type (permanent, contract, part-time), status (active, on leave, resigned), exit date.
- Pay: salary type (monthly, daily, hourly), basic and allowances (housing, transport, other), overtime rate multiplier (default 1.5×), payment mode (cash or bank) with bank details.
- Documents: ID, licence and medical/safety certificate numbers with **expiry dates**. An alert appears 30 days before expiry.
- Profile page tabs: Overview | Timings | Attendance | Sales | Leave | Advances | Payslips.

**b) Work schedule / roster**
- Weekly roster grid: employees down the side, days across the top, each cell holds a shift template (Morning 06–14, Evening 14–22, Night 22–06, Off) and an optional post (Nozzle 1–2, Shop counter, Office).
- Tools: copy last week, fill a pattern (e.g., rotate shifts weekly), mark weekly off, clear.
- Warnings for a double booking, rest under 8h between shifts, and weekly hours over the limit (setting, default 48h).
- When a shift is opened (5.5), the attendant picker is pre-filled from today's roster.

**c) Time clock and daily work timings**
- **Time-clock kiosk screen:** employee enters their PIN, then Clock in / Start break / End break / Clock out. It shows a large clock and the last action.
- Opening or closing a shift also clocks assigned attendants in and out automatically if they haven't done so themselves.
- **Daily timesheet** per employee per day: scheduled start/end, actual in/out, breaks, worked hours, **late minutes** (after a grace period, default 10 min), **early leave minutes**, **overtime hours**, and status (Present, Late, Half-day, Absent, Leave, Holiday, Weekly off).
- **Daily attendance board** for today: who is on duty now, who is late, who is absent, who is on leave.
- Manager corrections: edit in/out times with a required reason. Corrections are logged in the audit log and shown with a "corrected" badge.
- Missing clock-out is flagged on the next day.

**d) Leave management**
- Leave types (resource): Annual, Sick, Casual, Unpaid, each with a yearly quota, paid flag and carry-forward flag.
- Request flow: employee (or manager on their behalf) requests → manager approves or rejects with a note → the roster cell and timesheet become *Leave*.
- Leave balances per employee and type; leave calendar (month view).
- Public holidays (resource): a holiday marks the day for everyone; working on a holiday counts as overtime.

**e) Staff sales and performance (daily)**
- Each sale stores `attendantId`; each shift reading stores the attendant per nozzle.
- **Daily staff sales view:** per employee per day: litres by fuel, fuel amount, shop sales amount, number of transactions, credit sales, cash short/excess, hours worked, and **sales per hour**.
- Leaderboard (day / week / month) and a trend chart per employee.
- **Targets and incentives:** rules such as "x per litre above y litres/day" or "z % of shop sales" or "fixed bonus when the monthly target is hit". Earned incentives are calculated daily and summed into payroll.
- Shortage tracking: running total of cash shortages per employee, deducted in payroll according to a setting (full, or capped at % of salary).

**f) Advances and loans**
- Salary advance (recovered in full next payroll) or loan (recovered in fixed monthly instalments).
- Ledger per employee: issued, recovered, balance. Issuing one posts a cash-book outflow.

**g) Salary and payroll**
- **Payroll run** per month: draft → review → approved → paid.
- Per employee the run calculates:
  - Paid days = present + paid leave + holidays + weekly offs. Loss-of-pay (LOP) days = absent + unpaid leave.
  - Earnings: basic (pro-rated by paid days) + allowances + overtime pay + incentives + other earnings (manual).
  - Deductions: LOP, advance/loan instalment, cash shortages, other (manual, e.g., uniform).
  - **Net pay**.
- Manual adjustment lines allowed while in draft, each with a reason.
- Approve locks the run. **Pay** records a payment date and mode per employee; cash pay posts to the cash book and bank pay posts to the bank.
- **Payslip:** printable A5/A4 with the station header, attendance summary, earnings, deductions and net in words.
- **Salary register:** all employees for the month with totals, exportable to CSV.
- Final settlement on exit: pending salary + leave encashment − outstanding loans.

**h) My HR (self-service for any logged-in staff user)**
- My roster for this and next week, my timesheet, my sales today and this month, my incentives, leave balance and request, my advances, and my payslips.

**HR alerts on the dashboard:** staff absent or late today, unclocked shifts, pending leave requests, documents expiring, payroll not yet run after the 5th of the month.

### 5.12 Expenses
- Categories (resource): electricity, maintenance, salaries, rent, misc.
- Expense entry: date, category, amount, paid from (Till / Cash / Bank), note, attachment name (text only).
- Recurring templates (rent, internet) can be created with one click each month.

### 5.13 Accounts (simplified)
- **Cash book:** every cash in and out with running balance (sales cash, payments received, expenses, bank deposits, payroll).
- **Bank:** accounts, deposits (cash → bank), card/mobile settlements, bank charges.
- **Day close:** checklist (all shifts closed, all tanks dipped, cash counted, bank deposit recorded). Then it creates a **day snapshot** (sales, stock, cash, variances) and locks the date.
- Simple **P&L** for a period: Revenue − COGS (WAC) − Expenses − Payroll = Net.

### 5.14 Reports
All reports have a date range, filters, a table, totals, CSV export and print.
| Report | Contents |
|---|---|
| Daily Sales Report (DSR) | per fuel: opening, receipts, sales, closing, variance; amounts; payment split |
| Shift report | per nozzle/attendant readings, litres, amount, cash short/excess |
| Sales by product / payment / hour | aggregates and chart |
| Tank reconciliation | per tank per day, variance %, flags |
| Fuel receipts | deliveries, shortages, supplier |
| Stock report | shop stock, value, below-reorder |
| Customer ageing and statement | outstanding by bucket |
| Supplier outstanding | payables |
| Expense report | by category, by month |
| Roster | planned shifts per employee per week |
| Daily timesheet | scheduled vs actual in/out, worked hours, late, early leave, OT |
| Attendance register | month grid P/A/L/H/WO per employee, totals |
| Late and overtime | late count and minutes, OT hours per employee |
| Leave report | taken, balance, by type |
| Staff sales performance | per employee per day: litres, amounts, transactions, sales/hour, short/excess |
| Incentives | earned per rule per employee |
| Salary register | monthly earnings, deductions, net, payment mode |
| Payslips | per employee per month (print) |
| Advances and loans | issued, recovered, balance |
| Document expiry | upcoming expiries |
| Price change history | fuel, old → new, effective time |
| Profit and loss | period summary |
| Audit log | who did what, when |

### 5.15 Settings
- Station profile, currency symbol and decimals, volume unit (L / gal), date format, tax rates.
- Shift templates (name, start, end, break minutes).
- HR: late grace minutes, overtime multiplier, max weekly hours, working days per month (default 26 or calendar), shortage deduction policy, payroll day.
- Variance tolerance %, low-tank %, credit-block mode (block / warn).
- Users and roles (create user, set PIN, role).
- Theme: light / dark / system.
- Data: **Export backup (JSON)**, **Import backup**, **Reset demo data**, **Clear all**.

### 5.16 Cross-cutting
- Global search (Ctrl+K): customers, vehicles, invoices, products.
- Toast notifications, confirm dialogs for destructive actions.
- Audit log for every transactional write.
- Empty states with a call to action, and skeleton loading for heavy reports.
- Responsive: sidebar collapses under 1024px and becomes a drawer under 768px; POS is touch-friendly.

---

## 6. Roles and permissions
| Area | Admin | Manager | Cashier | Accountant | Staff |
|---|:-:|:-:|:-:|:-:|:-:|
| Dashboard | ✔ | ✔ | limited | ✔ | – |
| Setup / Pricing | ✔ | view | – | view | – |
| Shifts open/close | ✔ | ✔ | own | view | – |
| Shift approve | ✔ | ✔ | – | – | – |
| POS sales | ✔ | ✔ | ✔ | – | – |
| Void sale / override credit | ✔ | ✔ | – | – | – |
| Tanks / dips / receipts | ✔ | ✔ | dips only | view | – |
| Purchases / suppliers | ✔ | ✔ | – | ✔ | – |
| Customers / payments | ✔ | ✔ | view | ✔ | – |
| Employees / documents | ✔ | ✔ | – | view | – |
| Roster | ✔ | ✔ | view | view | own |
| Time clock (kiosk) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Timesheet corrections | ✔ | ✔ | – | – | – |
| Leave approve | ✔ | ✔ | – | – | – |
| Staff performance / incentives | ✔ | ✔ | own | ✔ | own |
| Payroll run / approve | ✔ | prepare | – | ✔ | – |
| Payroll pay | ✔ | – | – | ✔ | – |
| My HR (self-service) | ✔ | ✔ | ✔ | ✔ | ✔ |
| Expenses | ✔ | ✔ | till only | ✔ | – |
| Accounts / day close | ✔ | ✔ | – | ✔ | – |
| Reports | ✔ | ✔ | shift only | ✔ | – |
| Settings / users / data | ✔ | – | – | – | – |

Permissions are strings (`shifts.approve`, `pos.void`…) mapped to roles in `core/auth.js`.

---

## 7. Business rules and formulas (`services/calc.js`)
| Name | Formula |
|---|---|
| Nozzle litres | `closing − opening − testLitres` (must be ≥ 0) |
| Nozzle amount | `litres × lockedPrice` |
| Expected cash | `openingFloat + cashSales + cashReceipts − tillExpenses − cashDrops` |
| Cash variance | `countedCash − expectedCash` (− = short, + = excess) |
| Dip → litres | linear interpolation on the tank calibration chart |
| Received litres | `(dipAfter − dipBefore) + salesDuringDecant` |
| Receipt shortage | `invoicedLitres − receivedLitres` |
| Book stock | `openingStock + receipts − meterSales` |
| Tank variance % | `(physical − book) / meterSales × 100` |
| Weighted avg cost | `(stockQty × wac + inQty × inCost) / (stockQty + inQty)` |
| Gross margin | `Σ(saleQty × (price − wacAtSale))` |
| Tax (inclusive) | `tax = gross × rate / (100 + rate)` |
| Ageing | days since invoice due date, then buckets |
| Days of cover | `currentStock / avgDailySales(7d)` |
| Worked hours | `clockOut − clockIn − breakMinutes/60` (night shift crosses midnight) |
| Late minutes | `max(0, clockIn − scheduledStart − graceMin)` |
| Early leave minutes | `max(0, scheduledEnd − clockOut)` |
| Overtime hours | `max(0, workedHours − scheduledHours)` (whole day on holiday / weekly off) |
| Staff sales per hour | `employeeSalesAmount / workedHours` |
| Paid days | `present + paidLeave + holidays + weeklyOffs` (half-day = 0.5) |
| LOP days | `workingDaysInMonth − paidDays` |
| Basic earned | monthly: `basic × paidDays / workingDays`; daily: `rate × paidDays`; hourly: `rate × workedHours` |
| Hourly rate (for OT) | `(basic + allowances) / workingDays / scheduledHoursPerDay` |
| Overtime pay | `otHours × hourlyRate × otMultiplier` |
| Incentive (per-litre rule) | `max(0, litres − threshold) × ratePerLitre` |
| Gross pay | `basicEarned + allowances + overtimePay + incentives + otherEarnings` |
| Net pay | `gross − loanInstalment − advanceRecovery − shortageDeduction − otherDeductions` |
| Shortage deduction | `min(totalShortages, capPct × gross)` when the policy is capped |

**Validation highlights**
- A closing reading cannot be below the opening reading; a meter rollover must be confirmed explicitly.
- A dip cannot exceed tank capacity, and a delivery cannot overfill above the safe-fill level (warning).
- A credit sale beyond the limit is blocked or warned (setting); an override needs `pos.override`.
- Only one open shift per nozzle at a time.
- Locked days are read-only everywhere.
- An employee cannot clock in twice without clocking out, and cannot be rostered on two shifts that overlap.
- Leave cannot exceed the balance for paid types (an unpaid type is suggested instead).
- An approved payroll run is read-only; timesheets inside a paid month are locked.
- An attendant must be clocked in (or is auto-clocked) to be assigned to a nozzle at shift open.

---

## 8. Key workflows (happy paths to demo)
1. **Morning:** Login as Manager → Open shift → assign 2 attendants → readings auto-filled.
2. **Sales:** Cashier → POS → fuel sale by amount (cash) → credit sale to fleet customer → shop sale (card).
3. **Delivery:** Record dip before → receive tanker 12,000 L → dip after → system shows a 38 L shortage.
4. **Close shift:** enter closing readings → count cash → short ₹/$ 120 → Manager approves.
5. **Day end:** record dips → reconciliation shows variance −0.21 % (OK) → bank deposit → Day close → date locked.
6. **Back office:** generate fleet invoice → receive payment → ageing updates → P&L report.
7. **HR day:** Manager plans next week's roster (copy last week, then adjust) → attendant clocks in at the kiosk 14 min late (flagged as Late) → works the shift → clocks out with 1.5h overtime → the daily staff sales view shows their litres, amount and sales/hour.
8. **HR month:** approve a leave request → issue a salary advance → run payroll for last month → review an employee's line (LOP, OT, incentive, shortage, advance recovery) → approve → pay → print a payslip.

---

## 9. Seed data (deterministic, `seed/generator.js`)
- Station "FuelDesk Demo Station"; currency from settings (default `₹`, editable).
- Fuels: Unleaded 91, Premium 95, Diesel; optional CNG disabled.
- 4 tanks (Unleaded 20 kL, Premium 15 kL, Diesel 2 × 20 kL), each with a horizontal-cylinder calibration chart.
- 4 dispensers × 2 nozzles = 8 nozzles.
- 15 shop/lube products, 3 suppliers, 6 credit customers (2 fleets with 4–6 vehicles each), 5 users (one per role).
- **HR:** 12 employees (6 attendants, 2 cashiers, 1 supervisor, 1 manager, 1 helper, 1 accountant) with mixed monthly/daily pay, rotating weekly rosters, clock-in/out times with realistic lateness and overtime noise, 2 absences, 3 leave requests (1 pending), 2 public holidays, 2 advances and 1 loan, an incentive rule, 1 document expiring soon, and last month's payroll paid with payslips.
- **30 days of history:** 2–3 shifts a day, meter readings with realistic hourly patterns, POS sales, dips with small random variance (and one out-of-tolerance day), 6–8 deliveries (one short), expenses, payments, 2 price changes, closed days except today.
- A seeded PRNG gives the same demo every reset.

---

## 10. Delivery phases
| Phase | Scope | Output |
|---|---|---|
| P0 Foundation | tokens, shell, router, db, dom, format, icons, base components | Empty app shell with nav, theme toggle |
| P1 Resource engine + Setup | define-resource, resource-page, products, tanks, dispensers/nozzles, payment methods, suppliers, customers, employees, leave types, holidays, expense categories | All masters editable |
| P2 Seed + Auth | generator, login, roles, permissions | Alive demo on first load |
| P3 Pricing + Shifts | price list, open/close/approve shift, cash counter | Core daily workflow |
| P4 POS | fuel/shop sale, credit sale, split pay, receipt, void | Sales capture |
| P5 Wet stock | dips, receipts, reconciliation, tank detail | Stock control |
| P6 Purchases + Inventory | PO, GRN, supplier bills/payments, stock ledger, adjustments | Procurement |
| P7 Credit | invoices, payments, statements, ageing | Receivables |
| P8 HRMS | employee profile, roster, time clock, timesheets, attendance board, leave, staff sales performance, incentives, advances/loans, payroll, payslips, My HR, HR reports | Full staff management |
| P8b Expenses | expenses, recurring templates | Back office |
| P9 Accounts | cash book, bank, day close, P&L | Money control |
| P10 Dashboard + Reports | KPIs, charts, alerts, all reports, CSV/print | Insight |
| P11 Polish | settings, backup/restore, global search, responsive, a11y, print, empty states, QA pass | Demo-ready |

---

## 11. QA checklist (run per phase)
- Reload keeps data; reset restores the seed; import of the exported backup round-trips.
- Shift totals equal the sum of nozzle amounts; cash variance is correct for the sample scenario.
- Reconciliation numbers match a manual calculation for one tank and one day.
- Locked day blocks edits; permissions hide and guard correctly for each role.
- Light/dark contrast meets WCAG AA; keyboard-only run through POS and close shift.
- No console errors; `localStorage` usage stays under 4 MB after seeding.

## 12. Risks
| Risk | Mitigation |
|---|---|
| localStorage 5 MB limit | Compact records, 30-day history, size meter in Settings |
| Floating-point money errors | Round at every calc boundary with `round2` |
| Code sprawl without a framework | Resource engine, strict layers, file-size rule |
| Demo data looking fake | Hourly sales curve, weekday/weekend factor, small random noise |
