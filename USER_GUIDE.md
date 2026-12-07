# FuelDesk user guide

FuelDesk runs the daily business of one fuel station: the forecourt, the till, the stock, the staff and the books. This guide explains every screen in four parts:

- **What it is**
- **Why it exists:** the business problem it solves
- **Who uses it:** which role
- **How to use it:** step by step

It is written for station owners, managers, cashiers, accountants and staff. It also suits anyone presenting FuelDesk to a client.

---

## Contents
1. [Getting started](#1-getting-started)
2. [Roles: who can do what](#2-roles-who-can-do-what)
3. [Finding your way around](#3-finding-your-way-around)
4. [A day at the station](#4-a-day-at-the-station)
5. [Today: dashboard, point of sale, shifts](#5-today)
6. [Forecourt: tanks and fuel pricing](#6-forecourt)
7. [Sales and stock: sales, customers, purchases, shop inventory](#7-sales-and-stock)
8. [People: HR and payroll](#8-people-hr-and-payroll)
9. [Me: My HR (staff self-service)](#9-me-my-hr)
10. [Back office: expenses, cash and bank, day close, reports](#10-back-office)
11. [System: station setup, settings, audit log](#11-system)
12. [Monthly routines](#12-monthly-routines)
13. [Presenting FuelDesk to a client](#13-presenting-fueldesk-to-a-client)
14. [FAQ and troubleshooting](#14-faq-and-troubleshooting)
15. [Glossary](#15-glossary)

---

## 1. Getting started

### Run it
FuelDesk is a website with no server behind it. Everything is saved in your browser.

1. Open a terminal in the project folder.
2. Run `npx serve .` (or `python -m http.server 8080`).
3. Open the address it prints, for example `http://localhost:3000`.

VS Code users can right-click `index.html` and choose **Open with Live Server** instead.

> Opening `index.html` by double-clicking it will not work. Browsers block the app's modules from loading off the disk, so it must be served over http.

### First load
The first time it opens, FuelDesk builds **30 days of realistic history**: shifts, sales, dips, deliveries, attendance, payroll, invoices and expenses. The station looks busy straight away.

### Sign in
The sign-in screen lists the demo users. Pick one and type their PIN on the keypad.

| User | Role | PIN | Lands on |
|---|---|---|---|
| Alex Morgan | Owner / Admin | 1111 | Dashboard |
| Daniel Brooks | Manager | 2222 | Dashboard |
| Sofia Alvarez | Cashier | 3333 | Dashboard |
| Priya Nair | Accountant | 4444 | Dashboard |
| James Carter | Staff | 5555 | My HR |

To change user without signing out, open the user menu (top right) and choose **Switch demo user**.

### Staff time clock PINs
The time clock kiosk uses each employee's own PIN, not the login PIN. In the demo, the PIN is the last two digits of the employee code typed twice. For example, EMP-005 uses `0505` and EMP-012 uses `1212`. The kiosk screen shows a few demo PINs as a reminder.

### Start fresh
**Settings → Data → Reset demo data** rebuilds the 30 days of history so that "today" is today again. Do this before every client demo.

---

## 2. Roles: who can do what

Every user has one role. The role decides which menu items appear and which buttons work. A hidden screen is not just hidden: typing its address directly sends you back to your home screen.

| Area | Owner / Admin | Manager | Cashier | Accountant | Staff |
|---|---|---|---|---|---|
| Dashboard | ✔ | ✔ | ✔ | ✔ | |
| Point of sale | ✔ | ✔ (void, override) | ✔ | | |
| Shifts: open and close | ✔ | ✔ | ✔ | view | |
| Shifts: approve | ✔ | ✔ | | | |
| Tanks: record dip | ✔ | ✔ | ✔ | view | |
| Tanks: receive fuel | ✔ | ✔ | | view | |
| Fuel pricing: change prices | ✔ | ✔ | | view | |
| Sales history | ✔ | ✔ | ✔ | ✔ | |
| Customers and credit | ✔ | ✔ | view | ✔ | |
| Purchases and suppliers | ✔ | ✔ | | ✔ | |
| Shop inventory | ✔ | ✔ (adjust) | view | view | |
| Employees, attendance, leave | ✔ | ✔ | | view | |
| Roster | ✔ | ✔ (edit) | view | view | |
| Payroll: prepare | ✔ | ✔ | | ✔ | |
| Payroll: approve and pay | ✔ | | | ✔ | |
| Expenses, cash and bank | ✔ | ✔ | | ✔ | |
| Day close | ✔ | ✔ | | ✔ | |
| Reports | ✔ | ✔ | | ✔ | |
| Station setup (master data) | ✔ | ✔ | | view | |
| Settings and audit log | ✔ | | | | |
| My HR (own records) | ✔ | ✔ | ✔ | ✔ | ✔ |

**Why roles matter:** cash and fuel are easy to lose and hard to trace. Splitting duties works like this:
- the cashier sells;
- the manager approves;
- the accountant pays;
- only the owner changes the rules.

This is the same separation an auditor expects.

---

## 3. Finding your way around

### The sidebar
Screens are grouped by when and where you use them:

| Group | Screens |
|---|---|
| **Today** | Dashboard, Point of sale, Shifts |
| **Forecourt** | Tanks & wet stock, Fuel pricing |
| **Sales & stock** | Sales, Customers & credit, Purchases, Shop inventory |
| **People** | Employees, Roster, Attendance, Leave, Staff sales, Payroll, Advances & loans |
| **Me** | My HR |
| **Back office** | Expenses, Cash & bank, Day close, Reports |
| **System** | Station setup, Settings, Audit log |

- Click a group name to fold it away. FuelDesk remembers which groups you folded.
- A red number next to a menu item means something there needs action, for example shifts waiting for approval.

### The top bar
- **Shift status** (left of your name):
  - the open shift, for example "Morning shift SH-0091";
  - "No open shift" in amber;
  - "1 shift to approve".

  Click it to jump to the shift.
- **Search** (`Ctrl+K`) finds customers, number plates, staff, products, receipts, shifts and invoices. Type at least two characters.
- **Theme:** light or dark. The dark theme suits a dim kiosk or night shift.
- **User menu:** your role, switch demo user, sign out.

### Keyboard
| Key | Does |
|---|---|
| `Ctrl+K` | Open search |
| `F2` | Go to the point of sale |
| `Tab` / `Shift+Tab` | Move between controls (focus is always visible) |
| `Enter` on a table row | Open that record |
| `Enter` on a column header | Sort by that column |
| Arrow keys in tabs and segmented buttons | Move between options |
| `Esc` | Close a drawer or dialog |

### Common patterns
- **Drawers** slide in from the right for forms (new customer, record dip). Your page stays behind them.
- **Confirm dialogs** appear before anything that cannot be undone (approve, void, close day, reset).
- **Tables** can be sorted, filtered with the chips above them, and exported to CSV where it makes sense.
- **Locked records:** anything dated on or before a closed day is read-only, and its edit buttons are gone.

---

## 4. A day at the station

This is how the screens fit together over 24 hours. Each step links to its section.

| Time | Who | What happens | Screen |
|---|---|---|---|
| 05:55 | Manager or cashier | Dip every tank before the morning shift. This is the official closing stock for yesterday. | [Tanks](#61-tanks--wet-stock) |
| 06:00 | Manager | Open the Morning shift: attendants on nozzles, cashier, cash float. Pump prices lock for the shift. | [Shifts](#53-shifts) |
| 06:00 | Staff | Clock in at the kiosk. | [Time clock](#86-time-clock-kiosk) |
| All day | Cashier | Sell fuel and shop items, take card, mobile and fleet payments. | [Point of sale](#52-point-of-sale) |
| Any time | Manager | Receive a tanker delivery and check for shortage. | [Tanks](#61-tanks--wet-stock) |
| 14:00 | Cashier or manager | Close the Morning shift: meter readings, cash count, settlement. Open the Evening shift. | [Shifts](#53-shifts) |
| 22:00 | Same | Close Evening, open Night. | [Shifts](#53-shifts) |
| Next morning | Manager | Approve last night's shift after checking any cash short. | [Shifts](#53-shifts) |
| Next morning | Accountant | Bank the cash, check variance, **close yesterday**. It becomes read-only. | [Day close](#103-day-close) |

---

## 5. Today

### 5.1 Dashboard

**What:** the station at a glance. It shows what needs attention, today's sales, the forecourt and the open shift.

**Why:** a manager walking in should know within ten seconds whether anything is wrong. It answers questions like these:
- Is a tank running low?
- Was a shift short?
- Is a fleet customer over their limit?
- Is anyone late?

**Who:** owner, manager, cashier, accountant. Each sees only the actions their role allows.

**What's on it:**

| Part | What it tells you |
|---|---|
| **Needs attention** | Exceptions only, most urgent first. Each has a button that goes straight to the fix (for example "Approve shift" or "Record dip"). The top five show; **Show N more** opens the rest. |
| **Figures strip** | Sales today so far, fuel sold, shop sales, credit sales, yesterday's sales and margin. Small arrows compare with the same day last week. |
| **Forecourt** | A live drawing of each tank, the fill level and the dispensers it feeds. Below it is the current price board. On narrow screens it becomes a simple list. |
| **Sales, last 14 days** | Daily trend. **Show table** reveals the numbers behind the chart. |
| **How customers paid** | Cash, card, mobile and fleet split for 7 days. |
| **Open shift** | Who is on, when it opened, buttons to view or close it. |
| **Receipts by hour** | Today against the same weekday last week, so you can see if the day is slow. |
| **Recent sales** | The latest receipts. |

**How to use it:**
1. Read **Needs attention** first. If it is empty, nothing is wrong.
2. Click an item's action button to fix it on the spot.
3. Use the buttons at the top (**Record dip**, **Receive fuel**, **Open shift**, **New sale**) for the common jobs.

> Figures for the open shift are estimates until it closes. Fuel sales are only final once the closing meter readings are in.

**Alerts it raises:**
- a tank below its low level;
- a wet-stock variance outside tolerance;
- a shift cash short beyond the cash tolerance;
- a shift awaiting approval;
- no shift open;
- a customer over their credit limit or with overdue invoices;
- low shop stock;
- late or missing staff;
- a missing clock-out;
- pending leave;
- roster conflicts;
- expiring staff documents.

---

### 5.2 Point of sale

**What:** the till. It sells fuel by nozzle and shop items, and takes cash, card, mobile or fleet credit.

**Why:** every receipt is tied to a shift, a nozzle and a person. Cash can be settled, and staff sales can be measured.

**Who:** cashier, manager, owner. Only managers can **void** a sale or **override** a credit limit.

**Before you start:** a shift must be open. If none is, the POS says so and offers **Open shift**. Prices are locked to the shift, so the price at the pump always matches the price on the receipt.

**How to sell fuel:**
1. Stay on the **Fuel** tab. Nozzles are grouped by dispenser (D1-N1, D1-N2 and so on), each with its fuel colour.
2. Pick a nozzle.
3. Choose **Amount** or **Litres** and type the figure with the on-screen keypad or your keyboard. The other value is worked out for you.
4. Press **Charge** to put it on the ticket.

**How to sell shop items:**
1. Switch to **Shop & lubricants**.
2. Tap products to add them. Use the quantity controls on the ticket to change amounts.
3. Add a discount if needed. Tax is included in the price and shown on the ticket.

**How to take payment:**
1. Press **Charge** on the ticket.
2. Choose the method: **Cash**, **Card**, **Mobile** or **Fleet / Credit**.
3. **Cash:** enter the amount tendered. The change is shown.
4. **Split payment across methods:** use this when, for example, part is paid by card and the rest in cash.
5. **Fleet / Credit:**
   - pick the customer, then the **vehicle** (plate);
   - enter the **odometer** reading if the fleet wants it on the invoice;
   - if the sale takes the customer past their credit limit, FuelDesk stops with **Credit limit exceeded**;
   - a manager can choose **Manager override**, give a reason, and **Override & charge**. The override is logged.
   - In Settings you can change "Over credit limit" from *Block* to *Warn only*.
6. **Sale complete:** choose **Print receipt** or **New sale**.

**On a phone or tablet:** the ticket sits below the products. Use the **Go to ticket** bar at the bottom to jump to it.

---

### 5.3 Shifts

**What:** the record of each work shift: who was on which nozzle, the opening and closing pump meter readings, the cash expected and the cash counted.

**Why:** it is how you control fuel and cash. The pump meters say how many litres left the tanks. Litres × price is the fuel money the shift must account for. Card, mobile and credit payments are taken off, and what is left must be in the cash drawer.

> **Expected cash = fuel by meters + shop sales − card − mobile − credit**

If the counted cash differs, the difference belongs to the person who held that nozzle or till.

**Who:**
- cashier and manager open and close shifts;
- manager and owner approve them;
- the accountant can view them.

**The Shifts list** shows open, awaiting-approval and closed shifts, with litres, sales and the cash result. The figures at the top show:
- how many are open now;
- how many await approval;
- litres for the last 7 days;
- net cash variance for 7 days.

#### Open a shift
1. **Shifts → Open shift** (or from the dashboard or POS).
2. Check the **business date** and choose the **shift** (Morning 06:00–14:00, Evening 14:00–22:00, Night 22:00–06:00).
3. Attendants are **pre-filled from the roster** for each nozzle. Change any you need to.
4. Choose the **shop cashier**.
5. Enter the **opening cash float**.
6. **Open shift.** The opening meter readings are taken from the last closing readings, and today's prices are locked.

#### Close a shift (three steps)
1. **Closing meter readings.** Enter the closing totaliser for each nozzle. In the demo, **Read pumps (demo)** fills realistic readings. Litres and fuel amount are calculated per nozzle.
2. **Cash count per employee.**
   - For each person, FuelDesk shows: fuel, plus shop, minus non-cash, equals **expected cash**.
   - Type the counted cash. **Exact** copies the expected figure; **Count notes** opens a denomination counter that adds the notes and coins for you.
3. **Review the settlement:** expected against counted for each person, and the totals. Press **Close shift**.

Staff on the shift are clocked out automatically when it closes.

#### Approve a shift
1. Open a shift marked **Awaiting approval**.
2. Check the meter readings and each person's cash result.
3. Results within the **cash tolerance** (default ₹200) are shown as a plain figure. Beyond it, they are badged **Short** or **Excess**.
4. Press **Approve shift**. Shortages flow into payroll as possible deductions, depending on the payroll settings.

**Shift detail** also has **Print report** (a one-page shift report) and the list of POS receipts in that shift.

---

## 6. Forecourt

### 6.1 Tanks & wet stock

**What:** the underground tanks. For each one you see the level, every dip reading, every delivery, and a daily check of what *should* be in the tank against what *is*.

**Why:** fuel is the biggest asset on site and the easiest to lose, through:
- leaks;
- theft;
- meter drift;
- short deliveries;
- temperature.

Daily **wet-stock reconciliation** finds losses within a day, not at the year-end stock take.

> **Book stock** = opening dip + deliveries − meter sales
>
> **Variance** = physical dip − book stock

A variance beyond the tolerance (default ±0.5% of sales) is flagged.

**Who:**
- cashier and manager record dips;
- the manager receives deliveries;
- the owner and accountant view.

**Tabs:**

| Tab | Shows |
|---|---|
| **Tanks** | Every tank as a gauge: capacity, book stock, % full, ullage, days of cover, last dip. Tanks below their low level are marked. |
| **Reconciliation** | For a chosen day, per tank: opening dip, receipts, meter sales, book closing, physical dip, variance. Out-of-tolerance rows stand out. |
| **Dip readings** | Every dip with depth (mm), volume, water and who recorded it. |
| **Deliveries** | Every tanker received, with invoiced and received litres and any shortage. |

#### Record a dip
1. Press **Record dip** and pick the tank.
2. Enter the **dip reading in mm** from the dipstick, and **water in mm** if any.
3. FuelDesk converts mm to litres using the tank's **calibration chart**. It shows the **volume from dip**, the **book stock now** and the **difference against book**.
4. **Save dip.**

> **The 05:55 rule:** the dip taken just before the morning shift (05:55) is the **closing stock for the previous day**. That is why the reconciliation for 28 Nov uses the dip taken early on 29 Nov.

#### Receive a fuel delivery
1. Press **Receive fuel** and pick the tank.
2. Enter the **supplier**, **supplier invoice number**, **tanker number**, **invoiced litres** and **cost per litre**.
3. Enter the **dip before** and **dip after** (mm), plus any **litres sold during decanting** if pumps kept running.
4. FuelDesk shows **received litres** and the **shortage against the invoice** as you type, with a warning if it is significant. You can also record density.
5. **Save delivery.** Book stock rises, a supplier bill is created, and the fuel's average cost is updated.

**Tank detail** (click a tank) shows:
- the current level and book stock;
- ullage to safe fill;
- average daily sales, days of cover;
- the 30-day net variance and a **daily variance chart**;
- tabs for its reconciliation, dips, deliveries and calibration chart.

---

### 6.2 Fuel pricing

**What:** pump prices for each fuel, with average cost, margin and a full history of changes.

**Why:** prices change often. Every change must be dated, explained and traceable. Prices are **locked per shift**, so a change mid-shift does not upset the shift's meter settlement. The new price applies from the next shift.

**Who:** owner and manager change prices; others view.

**How to change a price:**
1. On the fuel's card, press **Change price**.
2. Enter the **new price per litre**, the **effective from** time and a **reason**.
3. **Save price.** The price history records the old price, the new price, the change and who made it.

---

## 7. Sales and stock

### 7.1 Sales

**What:** every POS receipt: fuel, shop and account sales.

**Why:** to look up a receipt, reprint it, void a mistake, or answer "what did we sell, to whom, and how did they pay".

**Who:** owner, manager, cashier, accountant. Only managers and owners can void.

**How:**
1. Filter by date, type (fuel or shop), payment, staff or customer.
2. Click a receipt to open it. You can **Print** it or **Void sale** with a reason.
3. **Export CSV** downloads the filtered list.

> Fuel *money* is settled from meter readings at shift close. POS receipts show what was rung up, and the meters are the authority.

---

### 7.2 Customers & credit

**What:** fleet and company accounts that buy on credit. It covers credit limits, vehicles, monthly invoices, payments and ageing.

**Why:** fleet customers are good business but a cash-flow risk. FuelDesk:
- blocks sales over the limit;
- invoices unbilled sales in bulk;
- shows how old each balance is;
- records collections.

**Who:**
- owner, manager and accountant manage accounts and payments;
- the cashier can view accounts (and sells on credit at the POS).

**The list:**
- **Figures:** total receivable, overdue invoices, accounts over limit, unbilled credit sales.
- **Accounts tab:** limit, outstanding, a **limit used** bar, and an **age of balance** bar (current, 30, 60, 90+ days).
- **Invoices tab:** every invoice with period, due date and balance.
- **Payments tab:** every payment received.

**How to add a customer:** **New customer** → name, type (company, individual or fleet), tax ID, address, **credit limit**, **payment terms (days)**, opening balance → then add **vehicles** (plate, fuel type, optional monthly limit).

**How to invoice:**
- *One customer:* open the customer → **Unbilled sales** tab → **Create invoice**.
- *Everyone at once:* on the list, **Generate invoices** bills all unbilled credit sales.

**How to receive a payment:** open the customer → **Receive payment** → amount, method (bank transfer, cheque, cash, card), reference → **Record payment**. Payments settle the oldest invoices first.

**Customer detail** shows:
- an account summary: balance, available credit, credit sales over 30 days, last payment;
- tabs for **Ledger**, **Invoices**, **Unbilled sales** and **Vehicles**;
- a printable **Statement**;
- tax invoices you can **print** one by one.

---

### 7.3 Purchases

**What:** buying. It covers purchase orders for shop stock, fuel deliveries, supplier bills, supplier payments and the supplier list.

**Why:** so the station knows what it ordered, what arrived, what it owes and to whom.

**Who:** owner, manager and accountant.

**Tabs and how to use them:**

| Tab | Do this |
|---|---|
| **Purchase orders** | **New order** → supplier, dates, lines (product, qty, cost) → save as *Draft* or *Sent to supplier*. When goods arrive, **Receive goods**: stock goes up and a bill is created. |
| **Fuel deliveries** | All tanker receipts. **Record delivery** opens the same form as on Tanks. |
| **Supplier bills** | What is owed, with due dates and balances. |
| **Payments** | **Pay supplier** → supplier, amount, method → **Record payment**. |
| **Suppliers** | Add or edit suppliers: contact, tax ID, payment terms, opening balance. |

Figures at the top:
- total payable;
- open purchase orders;
- fuel received in 30 days;
- delivery shortages in 30 days.

---

### 7.4 Shop inventory

**What:** lubricants, car care and convenience items. Each shows stock on hand, reorder level, average cost, price and margin.

**Why:** shop items are high-margin but small and easy to lose. Low stock means lost sales.

**Who:** owner and manager adjust stock; cashier and accountant view.

**How:**
- **Stock on hand** tab: the level against the reorder point. Items below it are flagged and also appear on the dashboard.
- **Adjust stock:**
  1. Choose the product.
  2. Choose the type: **Physical count** (sets the quantity), **Damaged / expired** (removes stock) or **Correction (+/−)**.
  3. Enter the quantity and a reason, then **Save adjustment**.
- **Movements** tab: every stock in and out, with reference and value.
- **Purchase orders** button: goes to Purchases to reorder.

Cost uses the **weighted average cost (WAC)**, so margin stays accurate as buying prices change.

---

## 8. People: HR and payroll

HR in FuelDesk is built around the forecourt. Shifts, nozzles and cash all link back to the person who worked them.

### 8.1 Employees

**What:** the staff directory, plus a full profile for each person.

**Why:** one place for everything about a person: who they are, what they earn, when they work, what they sold, and what they owe or are owed.

**Who:** owner and manager edit; the accountant views.

**The directory:**
- **Figures:** active staff, on duty now, on leave today, monthly payroll cost.
- **Filters:** department, designation, status.
- **Export** downloads the list.

**Add an employee:** **New employee** and fill in:
- personal details;
- job (code, designation, department, employment type, join date);
- **pay**: salary type (monthly, daily wage or hourly), basic, housing and transport allowance, overtime multiplier, payment mode;
- a **time-clock PIN**.

**The profile** (click a person) has these tabs:

| Tab | Shows |
|---|---|
| Overview | Personal, job, pay and documents (with expiry dates) |
| Daily timings | Every day's clock-in, breaks and clock-out against the roster, as a timeline |
| Attendance | Monthly calendar: present, late, half day, absent, leave, holiday, weekly off, overtime |
| Sales | Litres, fuel and shop sales, transactions, sales per hour and cash short or excess, day by day |
| Leave | Requests and balances. **Request leave** on their behalf |
| Advances | Advances and loans. **Issue advance** |
| Payslips | Every payslip, viewable and printable |

---

### 8.2 Roster

**What:** a weekly planner of who works which shift and on which post (nozzle, shop, supervisor).

**Why:** the roster **pre-fills attendants when a shift is opened**, sets the expected start time used to measure lateness, and warns about clashes.

**Who:** owner and manager edit; others view.

**How:**
1. Move between weeks with **Previous week**, **Next week** and **This week**.
2. Click a cell (person × day) to set their shift and post, or mark them off.
3. Totals per shift show how many staff are planned.
4. **Copy last week** fills the week from the previous one, then you tweak it.
5. Warnings show conflicts, for example:
   - a double booking;
   - too little rest between shifts (default 8 h);
   - too many weekly hours (default 48).

---

### 8.3 Attendance

**What:** who is on duty, who is late, and every person's daily work timings.

**Why:** pay depends on it. Lateness and overtime need evidence, and missing clock-outs must be fixed before payroll.

**Who:** owner and manager edit; the accountant views.

**Tabs:**

| Tab | Shows |
|---|---|
| **Today** | On duty now, late today, not clocked in, on leave, starting later |
| **Monthly register** | A grid of codes for each person and day (present, late, absent, leave and so on) with overtime |
| **Timesheets** | Each day's scheduled time against actual: in, out, worked, late minutes, early-out, overtime |

**How to correct a timesheet** (for example a missing clock-out):
1. Open the row.
2. Fix the clock-in, clock-out or break minutes.
3. Enter a **reason for correction**. This is mandatory and audited.
4. **Save correction.**

> Lateness counts after a **grace period** (default 10 minutes). Overtime is time worked beyond the rostered shift.

---

### 8.4 Leave

**What:** leave requests, approvals, a team calendar, balances and public holidays.

**Why:** so the roster knows who is away, payroll knows which days are paid, and staff know what they have left.

**Who:**
- owner and manager approve;
- anyone can request their own leave from My HR.

**Leave types** (from setup): annual 21 days (carries forward), sick 10, casual 6, unpaid 30 (not paid).

**Tabs and how to use them:**
- **Requests:** **Approve**, or **Reject** with a reason. Pending requests also show on the dashboard.
- **Calendar:** who is away each day this month.
- **Balances:** entitlement, taken and remaining per person and type.
- **Holidays:** **Add holiday** (name and date). Holidays are paid and shown in attendance.
- **New leave request:** enter the employee, type, dates (half day allowed) and reason.

---

### 8.5 Staff sales

**What:** sales done by each employee each day, taken from the nozzle meter readings and their POS transactions.

**Why:** to reward the best performers fairly, spot cash problems early, and calculate incentives.

**Who:** owner and manager; the accountant views.

**How:**
1. Pick a period: **Yesterday**, **Today**, **Last 7 days**, **This month** or **Custom**.
2. The **Leaderboard** ranks staff by fuel litres, fuel and shop sales, transactions, hours, **sales per hour**, incentive earned and **cash short / excess**.
3. Click a person to see their **daily sales trend**.
4. The highlights show the top seller, the best sales per hour, litres by staff, cash shortages and incentives earned.

**Incentive rules** (set in Station setup):
- *Forecourt volume bonus:* attendants and helpers earn ₹0.10 per litre above 1,500 L a day.
- *Shop sales commission:* cashiers earn 2% of shop sales for the month.

---

### 8.6 Time clock (kiosk)

**What:** a full-screen clock-in screen for a tablet at the station. Staff use their own 4-digit PIN.

**Why:** accurate punches with no paper and no buddy-punching. It doesn't need a manager signed in.

**Who:** every employee. Open it from the sign-in screen (**Staff time clock**) or go to `/time-clock`.

**How:**
1. Type your 4-digit PIN.
2. The screen shows your name, today's rostered shift and your status (Not clocked in, On duty or On break).
3. Press **Clock in**, **Start break**, **End break** or **Clock out**.
4. It returns to the PIN pad, ready for the next person.

---

### 8.7 Payroll

**What:** monthly salary for every employee. It covers pay based on attendance, overtime, incentives and deductions, then approval, payment and payslips.

**Why:** fuel station pay is complicated:
- shift staff work overtime;
- some are daily or hourly;
- shortages may be recovered;
- advances must come back.

FuelDesk builds the figures from the records you already keep, so nothing is retyped.

**Who:**
- owner, manager and accountant **prepare**;
- owner and accountant **approve** and **pay**. This keeps the person who prepares apart from the person who releases money.

**How (a payroll run):**
1. **Payroll → Run payroll** → choose the month → **Build draft**.
2. FuelDesk works out a line for each person:
   - **Paid days** = present + paid leave + holidays + weekly offs. Absent and unpaid days are **LOP** (loss of pay).
   - **Basic earned**, pro-rated for LOP, plus **allowances**.
   - **Overtime pay** = OT hours × hourly rate × overtime multiplier (default 1.5).
   - **Incentives** from the incentive rules.
   - **Deductions:** advance recovery, loan instalment, and **cash shortage** for the month. Under the default policy the shortage is capped at 10% of gross; it can be set to full or none.
   - **Net pay** = gross − deductions.
3. Check the **salary register**. Use **Adjust** on a line to add other earnings or deductions, and **Recalculate** if records changed.
4. **Approve payroll.** The figures freeze.
5. **Mark as paid** → **Pay now**. Advances and loans are reduced, and the salary payments go to the cash book or bank.
6. **Print payslips** for everyone, or open one **Payslip** to print.

Payroll is due by the 5th of the next month (changeable in Settings).

---

### 8.8 Advances & loans

**What:** money given to staff ahead of salary.

**Why:** a common practice at fuel stations. Recovery must be automatic and visible to both sides.

**Who:** owner, manager, accountant.

**How:**
1. **Issue advance / loan** and choose the employee.
2. Choose the type:
   - **Salary advance:** recovered in full from the next payroll.
   - **Loan:** recovered in **monthly instalments**. Set the instalment.
3. Enter the amount, date issued and purpose, then **Issue**.

The **Ledger** and **Balances** tabs show issued, recovered and outstanding amounts. Staff see their own in My HR.

---

## 9. Me: My HR

**What:** self-service for every employee.

**Why:** staff can see their own hours, sales, leave and pay without asking the office. Fewer disputes and fewer interruptions.

**Who:** everyone. The **Staff** role sees *only* this screen.

**Tabs:**

| Tab | Shows |
|---|---|
| Overview | Hours and overtime this month, sales today and this month, incentive earned, leave balance, **my roster this week and next** |
| My timesheet | Daily clock-in, clock-out, breaks, late and overtime |
| My sales | Day-by-day sales and cash results |
| Leave | Balances, past requests, **Request leave** |
| Advances | What I owe and what has been recovered |
| Payslips | Every payslip, printable |

If a user has no linked employee record (set in Settings → Users & roles), My HR says so.

---

## 10. Back office

### 10.1 Expenses

**What:** operating costs: electricity, maintenance, rent, internet, cleaning, security, bank charges and so on.

**Why:** profit is sales minus costs, and cash paid out must be explained. Expenses paid in cash or from the till are recorded in the cash book; bank-paid expenses come off the bank balance.

**Who:** owner, manager, accountant.

**How:**
1. **New expense** → category, **paid from** (cash, shift till or bank), amount, description, receipt number → **Save**.
2. **Recurring expenses** (rent, internet, security): **Post now** posts this month's fixed amounts in one go.
3. Review by month in the **By category** and **Daily spend** charts. The **All expenses** list can be filtered by category and payment source.

---

### 10.2 Cash & bank

**What:** cash on hand, bank balance, and profit and loss.

**Why:** to know where the money is today, and whether the business made money this month.

**Who:** owner, manager, accountant.

**Tabs:**

| Tab | Shows |
|---|---|
| **Cash book** | Opening balance, money in (shift cash, payments received), money out (expenses, deposits, salaries), closing balance, line by line |
| **Bank** | Bank transactions with a running balance |
| **Profit & loss** | Net sales, cost of sales, gross profit, operating expenses, net profit, and *where the money goes* |

**Record a bank transaction:** **Bank transaction** and choose the type:
- **Cash deposit** (cash → bank): the usual daily banking;
- **Withdrawal** (bank → cash);
- **Card / mobile settlement:** money arriving from the card processor;
- **Bank charge.**

Then enter the amount, date and reference.

Switch the period between **This month** and **Last 30 days**.

---

### 10.3 Day close

**What:** the end-of-day lock. It checks that the day is complete, takes a snapshot of its totals, and makes everything on or before that date **read-only**.

**Why:** once the books for a day are agreed, nobody should change them quietly. This is the control auditors and owners rely on.

**Who:** owner, manager, accountant.

**How:**
1. Pick the **business date** (usually yesterday).
2. Work through the **closing checklist**:
   - all shifts closed and approved;
   - all tanks dipped (the 05:55 dip);
   - the cash deposit recorded.
3. Review the **Day summary** (shifts, fuel sold, fuel and shop sales, non-cash, cash collected, cash short or excess, total) and the **wet-stock reconciliation**.
4. **Close day** → confirm.

The day joins **Closed days** with who closed it and when. From then on, records dated that day or earlier cannot be edited anywhere.

---

### 10.4 Reports

**What:** 27 reports in five groups. Each has a summary, a chart where useful, a full table, **CSV** export and **Print**.

**Why:** the owner, the accountant, the oil company and the tax office all ask for numbers in different shapes.

**Who:** owner, manager, accountant.

**How:**
1. Pick a report from the list on the left.
2. Set its period: a date, a month, or a date range with quick buttons (7d, 30d and so on).
3. Read the summary and chart. Use **CSV** for Excel and **Print** for paper or PDF.

| Group | Reports |
|---|---|
| **Operations** | Daily sales report (DSR); Shift report; Sales by product; Sales by payment method; Sales by hour; Tank reconciliation; Fuel deliveries; Price change history |
| **HR** | Roster; Daily timesheet; Attendance register; Late & overtime; Leave report; Staff sales performance; Incentives; Salary register; Advances & loans; Document expiry |
| **Inventory** | Stock valuation; Stock movements |
| **Receivables and payables** | Customer ageing; Customer statement summary; Supplier outstanding |
| **Finance and system** | Expense report; Cash book; Profit & loss; Audit log |

> The **DSR** is the most used report in a fuel station. Per fuel, it shows opening dip, receipts, meter sales, book against physical closing, and amounts, all on one page.

---

## 11. System

### 11.1 Station setup

**What:** the master data every other screen depends on.

**Why:** set it up once, correctly, and everything else follows: prices, tank alerts, nozzle mapping, leave entitlement, incentives.

**Who:** owner and manager edit; the accountant views.

| Tab | What you set |
|---|---|
| **Products** | Fuels, lubricants and shop items: category, unit, fuel colour, price (incl. tax), cost, tax rate, reorder level |
| **Tanks** | Code, fuel, capacity, diameter, low-level alert %, safe fill %. The **calibration chart** (mm → litres) is generated for horizontal cylinders and can be viewed |
| **Dispensers** | Make and model, and their nozzles |
| **Nozzles** | Which dispenser, nozzle number, **which tank it draws from**, current totaliser reading |
| **Payment methods** | Display names |
| **Expense categories** | Name, recurring flag, monthly amount |
| **Leave types** | Days a year, paid, carry forward |
| **Public holidays** | Name and date |
| **Incentive rules** | Per litre above a daily threshold, % of shop sales, or a fixed bonus on a monthly target, and which designations they apply to |

Each tab works the same way: **New**, click a row to edit, deactivate rather than delete.

---

### 11.2 Settings

**What:** station-wide rules, users and data.

**Why:** every station has its own tolerances, shifts and policies.

**Who:** owner / admin only.

| Tab | Settings |
|---|---|
| **General** | Station name, address, tax ID, currency symbol, volume unit (L or gal); **wet-stock variance tolerance %** (0.5); **cash variance tolerance** (₹200: smaller shorts are not flagged); default low-tank alert % (25); **over credit limit**: block (manager override) or warn only; opening cash balance; theme (light, dark, follow system) |
| **Shift templates** | Name, start, end, break minutes. **Add shift** / **Remove** → **Save templates** |
| **HR & payroll** | Late grace (10 min); overtime multiplier (1.5); max weekly hours (48); min rest between shifts (8 h); working days per month (26); payroll due by day (5); **cash shortage deduction**: in full, up to a cap (10% of gross), or not at all |
| **Users & roles** | Each user's name, job title, role, PIN and **linked employee** (needed for My HR) |
| **Data** | **Export backup (JSON)**; **Import backup**; **Reset demo data**; browser storage usage |

> **Back up before you experiment.** Everything lives in this one browser. Clearing browser data, or using another browser or computer, starts from scratch. Use **Export backup** to keep a copy and **Import backup** to restore it.

---

### 11.3 Audit log

**What:** a trail of every create, update and delete: who, when, which area, which record.

**Why:**
- accountability;
- answering "who changed this price?" or "who voided that sale?";
- a record of every override and correction, with its reason.

**Who:** owner / admin.

**How:** filter by user, area or action. **Export CSV** for an outside auditor.

---

## 12. Monthly routines

| When | Who | Task | Where |
|---|---|---|---|
| 1st | Manager | Post recurring expenses | Expenses → Recurring → Post now |
| 1st–2nd | Accountant | Generate customer invoices for last month | Customers → Generate invoices |
| 1st–3rd | Manager | Fix missing clock-outs; approve or reject pending leave | Attendance; Leave |
| 1st–3rd | Manager / accountant | Run payroll → adjust → approve | Payroll |
| By 5th | Accountant | Mark payroll paid; print payslips | Payroll run |
| Weekly | Manager | Copy and adjust next week's roster | Roster |
| Weekly | Accountant | Chase overdue fleet accounts; pay due supplier bills | Customers; Purchases |
| Monthly | Owner | Review P&L, staff sales, tank reconciliation, document expiry | Reports |

---

## 13. Presenting FuelDesk to a client

**Before the meeting:**
1. **Settings → Data → Reset demo data**, so today's date is fresh.
2. Sign in as **Daniel Brooks (Manager, 2222)**.

**What the demo data is set up to show:**
- a Morning shift running now;
- last night's shift **waiting for approval**;
- tank **T4 (Diesel) low**, at about a fifth full;
- tank **T2 out of tolerance** on one day;
- **City Cabs Co.** over its credit limit, with an overdue invoice;
- low stock on brake fluid and sandwiches;
- one older shift **short ₹1,200**;
- in HR:
  - a late attendant today;
  - a missing clock-out;
  - a pending leave request;
  - a roster conflict;
  - an expiring certificate;
  - last month's payroll paid.

**A ten-minute walk-through:**
1. **Dashboard:** read *Needs attention* aloud. Each item is a real problem with a one-click fix.
2. **Shifts:** approve last night's shift and show each person's cash result. Open the Morning shift → **Close shift** → Read pumps → count cash → review.
3. **POS:**
   - sell fuel by amount;
   - try a fleet sale to City Cabs, which is **blocked**, then show the manager override;
   - make a shop sale with split payment and print the receipt.
4. **Tanks:** Reconciliation → the T2 day. **Receive fuel** and watch the shortage update live.
5. **Customers:** City Cabs' ageing and overdue invoice → receive a payment → print the statement.
6. **HR:**
   - Roster (the conflict warning);
   - Attendance (late today, then fix the missing clock-out with a reason);
   - **Time clock** with PIN `0505`;
   - Staff sales leaderboard;
   - Payroll (open a payslip).
7. **Day close:** the checklist → close yesterday → show the edit buttons gone.
8. **Reports:** DSR, tank reconciliation, salary register, P&L, then CSV and Print.
9. Switch to **dark mode**, then **Switch demo user → James Carter (Staff)** to show self-service.

---

## 14. FAQ and troubleshooting

**The page is blank, or the console says "Failed to load module script".**
You opened the file from disk. Serve the folder (`npx serve .`) and use the http address.

**My changes disappeared.**
Data lives in *this* browser's storage. A different browser, a private window or cleared site data starts fresh. Use Settings → Data → Export backup to keep a copy.

**The dates in the demo look old.**
The history was generated on the day you first opened it. **Reset demo data** moves it to today.

**I can't edit a sale, dip or expense.**
Its date is on or before a closed day. That is intentional. Closed days are read-only.

**The POS says "No open shift".**
Open one from Shifts (or use the button on the POS screen). You cannot sell without a shift, because sales must settle against one.

**A fleet sale was blocked.**
The customer is over their credit limit. A manager can override with a reason, record a payment first, or the owner can switch the rule to *warn only* in Settings.

**A shift shows a small short but no "Short" badge.**
It is within the cash tolerance (default ₹200). Change the tolerance in Settings → General.

**A menu item is missing.**
Your role doesn't include it, and opening its address sends you back to your home screen. See [Roles](#2-roles-who-can-do-what).

**My HR says "No employee record linked".**
The owner needs to link your user to an employee in Settings → Users & roles.

**The dashboard sales figure doesn't match the shift report.**
During an open shift, fuel sales are estimated from POS receipts. After closing, they come from meter readings, which are the authority.

---

## 15. Glossary

| Term | Meaning |
|---|---|
| **Book stock** | What should be in a tank: opening + deliveries − meter sales |
| **Calibration chart** | Table converting dip depth (mm) to litres for a given tank shape |
| **Day close** | Locking a business day so its records can't change |
| **Dip** | Measuring fuel depth in a tank with a dipstick (or probe) |
| **DSR** | Daily sales report, the standard fuel station daily summary |
| **Expected cash** | What the drawer should hold: fuel by meters + shop − non-cash |
| **Float** | Cash put in the till at the start of a shift for giving change |
| **LOP** | Loss of pay: unpaid absent days deducted from salary |
| **Meter / totaliser** | The cumulative litre counter on each nozzle. Closing − opening = litres sold |
| **Nozzle** | One hose on a dispenser, linked to one tank |
| **Override** | A manager allowing something the rules block, with a reason, logged |
| **Shortage (delivery)** | Litres invoiced minus litres actually received |
| **Short / excess (cash)** | Counted cash minus expected cash |
| **Ullage** | Empty space left in a tank (up to its safe fill level) |
| **Variance** | Physical dip − book stock. Small is normal; large means investigate |
| **WAC** | Weighted average cost, used for stock value and margin |
| **Wet stock** | Fuel held in tanks |
