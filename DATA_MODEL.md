# DATA_MODEL.md — Collections

Storage key: `fd:v1:<collection>`, holding a JSON array of records.
Every record has `id` (string, `<prefix>_<random8>`), `createdAt` and `updatedAt` (ISO strings).
Meta keys: `fd:meta` = `{ schemaVersion, seededAt, counters: { INV: 12, SH: 88 … }, closedUntil: 'YYYY-MM-DD' }`.
Schema history: v1 initial; v2 adds `settings.cashTolerance` (the migration in `db.js` sets 20 on older data and older backups); v3 moves the station to Indian rupees (`$` becomes `₹`, a tolerance of 20 becomes 200; dollar-priced demo data is reseeded once at boot).

Types: `str`, `num`, `bool`, `date` (YYYY-MM-DD), `dt` (ISO datetime), `ref:<collection>`, `enum(a|b)`, `[]` = embedded array.

## Settings & users
**settings** (single record)
| field | type | note |
|---|---|---|
| stationName, address, phone, taxId | str | |
| currency | str | symbol, default `₹`; amounts use Indian grouping (12,34,567.00) and lakh/crore in compact figures |
| decimals | num | 2 |
| volumeUnit | enum(L\|gal) | |
| dateFormat | str | `DD MMM YYYY` |
| varianceTolerancePct | num | 0.5 |
| cashTolerance | num | 20 (shift cash differences up to this amount are not flagged) |
| lowTankPct | num | 20 |
| creditMode | enum(block\|warn) | |
| theme | enum(light\|dark\|system) | |
| shiftTemplates | [] `{ name, start, end, breakMinutes }` | |
| hr | `{ graceMin: 10, otMultiplier: 1.5, maxWeeklyHours: 48, workingDays: 26, minRestHours: 8, shortagePolicy: enum(full\|capped\|none), shortageCapPct: 10, payrollDay: 5 }` | |

**users**: `name str, role enum(admin|manager|cashier|accountant|staff), pin str, employeeId ref:employees, active bool`

**auditLog**: `at dt, userId ref, action enum(create|update|delete|void|approve|close), collection str, recordId str, summary str`

## Station setup
**products**: `code str, name str, kind enum(fuel|lube|shop), category str, unit str, color str (fuel only, token name), taxRate num, price num, cost num (WAC), stockQty num (non-fuel), reorderLevel num, active bool`
`stockQty` is a running balance kept in step with `stockMoves` (on purpose, for fast POS). The stock ledger is the audit trail.

**tanks**: `code str, productId ref:products, capacity num, diameterMm num, safeFillPct num, lowPct num, calibration [] { mm num, litres num } (generated for a horizontal cylinder), active bool`

**dispensers**: `code str, make str, active bool`

**nozzles**: `dispenserId ref, number num, tankId ref:tanks, totaliser num (last closing), active bool`

**paymentMethods**: `code enum(cash|card|mobile|credit|fleet), name str, active bool`

**prices**: `productId ref, price num, effectiveFrom dt, changedBy ref:users, note str`

## Shifts & sales
**shifts**
| field | type | note |
|---|---|---|
| number | str | SH-0001 |
| date | date | business date |
| template | str | Morning / Evening / Night |
| status | enum(open\|pending\|closed) | |
| openedAt, closedAt, approvedAt | dt | |
| openedBy, approvedBy | ref:users | |
| openingFloat | num | |
| prices | [] `{ productId, price }` | locked at open |
| readings | [] `{ nozzleId, attendantId, opening, closing, testLitres }` | |
| cashierId | ref:employees | shop counter (null on night shift) |
| settlements | [] `{ employeeId, counted }` | cash handed in per person at close |
| snapshot | obj | frozen totals at approval (litres, amounts, non-cash split, expected/counted cash, per-employee variance) |

Expected cash per person = their nozzle amount + their shop sales − their non-cash (card/mobile/credit/fleet) POS payments.

**sales**
| field | type | note |
|---|---|---|
| number | str | RC-0001 |
| at | dt | |
| shiftId | ref:shifts | |
| attendantId | ref:employees | who made the sale (staff performance) |
| type | enum(fuel\|shop) | |
| lines | [] `{ productId, nozzleId?, qty, price, discount, taxRate, cost }` | cost = WAC at sale |
| payments | [] `{ method, amount, ref? }` | split allowed |
| customerId, vehicleId | ref | credit/fleet only |
| odometer, driver | num, str | |
| invoiceId | ref:invoices | set when billed |
| status | enum(done\|void) | |
| voidReason | str | |

**cashDrops**: `shiftId ref, at dt, amount num, by ref:users`

## Wet stock
**dips**: `tankId ref, at dt, date date, dipMm num, litres num (calc), waterMm num, by ref:users`. The morning dip (05:55) of day D+1 is the closing stock of day D.

**fuelReceipts**: `number str, date date, supplierId ref, purchaseOrderId ref?, invoiceNo str, tankerNo str, tankId ref, invoicedLitres num, dipBeforeMm num, dipAfterMm num, salesDuring num, receivedLitres num (calc), shortage num (calc), costPerLitre num, density num?`

## Purchases & inventory
**suppliers**: `name str, contact str, phone str, email str, taxId str, termsDays num, openingBalance num`

**purchaseOrders**: `number str, date date, supplierId ref, status enum(draft|sent|partial|received|closed), lines [] { productId, qty, cost, receivedQty }`

**supplierBills**: `number str, supplierId ref, date date, dueDate date, amount num, ref str (PO/receipt)`

**supplierPayments**: `supplierId ref, date date, amount num, method enum(cash|bank|cheque), ref str`

**stockMoves**: `productId ref, date dt, type enum(purchase|sale|adjust|damage|return), qty num (+/−), cost num, refId str, note str`

## Customers & credit
**customers**: `name str, type enum(individual|company|fleet), phone str, email str, taxId str, address str, creditLimit num, termsDays num, openingBalance num, active bool`

**vehicles**: `customerId ref, plate str, productId ref, monthlyLimit num?, active bool`

**invoices**: `number str, customerId ref, date date, dueDate date, periodFrom date, periodTo date, saleIds [] ref:sales, amount num, tax num, status enum(open|partial|paid)`

**customerPayments**: `customerId ref, date date, amount num, method enum(cash|cheque|bank|card), ref str, allocations [] { invoiceId, amount }`

## Staff & expenses
### HRMS
**employees**
| field | type | note |
|---|---|---|
| code | str | EMP-001 |
| name, phone, address, nationalId | str | |
| dob | date | |
| emergencyContact | `{ name, phone, relation }` | |
| designation | enum(Attendant\|Cashier\|Supervisor\|Manager\|Helper\|Security\|Accountant) | |
| department | enum(Forecourt\|Shop\|Office) | |
| employmentType | enum(permanent\|contract\|part-time) | |
| status | enum(active\|on-leave\|resigned) | |
| joinDate, exitDate | date | |
| salaryType | enum(monthly\|daily\|hourly) | |
| basic | num | monthly amount, or daily/hourly rate |
| allowances | [] `{ name, amount }` | housing, transport… |
| otMultiplier | num | default from settings (1.5) |
| payMode | enum(cash\|bank) | |
| bank | `{ name, account, branch }` | |
| documents | [] `{ type, number, expiry date }` | ID, licence, medical |
| pin | str | 4-digit, time clock |

**rosters**: `employeeId ref, date date, template str (Morning|Evening|Night|Off), start str HH:mm, end str HH:mm, breakMinutes num, post str (Nozzle 1-2, Shop, Office)`. One record per employee per day.

**timesheets** (one per employee per worked day; stores only the raw punches)
| field | type | note |
|---|---|---|
| employeeId | ref | |
| date | date | business date of the clock-in (night shifts end next day) |
| punches | [] `{ type: in\|breakStart\|breakEnd\|out, at: dt, source: kiosk\|shift\|manual }` | |
| corrected | bool | set by a manager correction |
| reason, correctedBy | str, ref:users | required on correction |

The **daily summary** (scheduled vs actual, worked hours, late and early minutes, OT, status P/LT/H/A/L/HOL/WO) is derived by `services/hr/timesheet.js#daySummary` from roster + punches + approved leave + holidays. It is never stored.

**leaveTypes**: `name str, yearlyQuota num, paid bool, carryForward bool`

**leaveRequests**: `employeeId ref, leaveTypeId ref, from date, to date, days num, halfDay bool, reason str, status enum(pending|approved|rejected|cancelled), decidedBy ref:users, decidedAt dt, note str`

**holidays**: `date date, name str`

**incentiveRules**: `name str, type enum(perLitre|pctShop|targetBonus), productId ref?, threshold num, rate num, period enum(day|month), appliesTo [] designation, active bool`

**advances**: `employeeId ref, date date, type enum(advance|loan), amount num, instalment num (loan), note str, recoveries [] { payrollRunId, amount }`. The balance is derived.

**payrollRuns**
| field | type | note |
|---|---|---|
| month | str | YYYY-MM |
| status | enum(draft\|approved\|paid) | |
| workingDays | num | |
| lines | [] see below | frozen at approval |
| approvedBy, approvedAt | ref, dt | |

Payroll line: `{ employeeId, paidDays, lopDays, workedHours, otHours, basicEarned, allowances, overtimePay, incentives, otherEarnings [] {label, amount}, advanceRecovery, loanInstalment, shortageDeduction, otherDeductions [] {label, amount}, gross, totalDeductions, net, payMode, paidAt dt, paidRef str }`

Payslips are **derived** from a payroll line and rendered for print.

**Staff sales**: derived from `sales.attendantId`, `shifts.readings[].attendantId` and `shifts.snapshot` short/excess per attendant. Never stored separately.

### Expenses
**expenseCategories**: `name str, recurring bool, defaultAmount num`

**expenses**: `date date, categoryId ref, amount num, paidFrom enum(till|cash|bank), shiftId ref?, note str`

## Accounts
**bankAccounts**: `name str, bank str, number str, openingBalance num`

**bankTxns**: `bankAccountId ref, date date, type enum(deposit|withdrawal|settlement|charge), amount num, ref str`

**cashBook**: *derived*. Built by `services/cashbook.js` from sales, payments, expenses, bankTxns and payroll. Never stored.

**dayCloses**: `date date, closedBy ref, closedAt dt, snapshot { salesByProduct, litresByProduct, paymentSplit, tankStock, variances, cashInHand }`

## Derived (never stored)
Tank book stock · customer outstanding and ageing · supplier outstanding · cash book balance · stock value · staff daily sales and leaderboard · leave balances · advance/loan balances · incentives earned · payslips · dashboard KPIs · all reports.
