# FuelDesk: Fuel Station ERP Demo

A complete fuel station ERP that runs entirely in the browser. There is no server, no build step and no install. All data is stored in the browser's `localStorage`.

## Run it
```bash
cd "ERP demo"
npx serve .                  # or: python -m http.server 8080
```
Open the printed URL. VS Code users can also right-click `index.html` and choose **Open with Live Server**.
> It must be served over http. Opening `index.html` directly from disk will not load the modules.

On first load the app generates **30 days of realistic history**. Before each client demo, go to **Settings → Data → Reset demo data** so that "today" is fresh.

## Demo logins (PIN shown on the login screen)
| User | Role | PIN | What they see |
|---|---|---|---|
| Alex Morgan | Owner / Admin | 1111 | everything, including settings and audit |
| Daniel Brooks | Manager | 2222 | operations, HR, approvals |
| Sofia Alvarez | Cashier | 3333 | POS, shifts, dips |
| Priya Nair | Accountant | 4444 | finance, payroll, reports |
| James Carter | Staff | 5555 | self-service My HR only |

You can switch roles at any time from the user menu (top right). Staff **time clock** PINs are the two digits of the employee code repeated, e.g. EMP-005 → `0505`.

## 10-minute client demo script
1. **Dashboard** (Manager): today's sales, litres by fuel, tank gauges (T4 is low), 14-day chart, payment mix, and alerts (credit limit, variance, late staff, pending approval).
2. **Shifts:** approve last night's pending shift and show each person's cash short or excess. Then open the running Morning shift and use **Close shift**: Read pumps (demo) → cash count → review.
3. **POS:** sell fuel by amount, then make a fleet credit sale to *City Cabs Co.* It is blocked for being over limit; show the manager override. Finish with a shop sale with split payment and print the receipt.
4. **Tanks:** open the reconciliation tab and the T2 out-of-tolerance day, then **Receive fuel** with a live shortage preview.
5. **Customers:** City Cabs' ledger, ageing and overdue invoice. Receive a payment and print the statement.
6. **HR:**
   - Roster planner (conflict warning).
   - Attendance (late today, missing clock-out → correct with a reason).
   - **Time Clock** kiosk (PIN `0505`).
   - Staff Sales leaderboard.
   - Payroll (last month paid → open a payslip).
7. **Day Close:** the checklist, then close yesterday; the date becomes locked.
8. **Reports:** DSR, tank reconciliation, salary register, P&L. Export to CSV and print.
9. Switch to dark mode, and to **Staff** to show self-service My HR.

## Docs
- [USER_GUIDE.md](USER_GUIDE.md): every screen explained (what, why, who, how), daily and monthly routines, demo script, FAQ
- [docs/FuelDesk-User-Manual.pdf](docs/FuelDesk-User-Manual.pdf): illustrated user manual for station staff (source: `docs/manual/manual.html`, printed to PDF from Edge)
- [AGENTS.md](AGENTS.md): coding rules and conventions
- [PLAN.md](PLAN.md): scope, architecture, features, workflows
- [DATA_MODEL.md](DATA_MODEL.md): collections and fields
- [DESIGN.md](DESIGN.md): colors, typography, layout, components
- [PROGRESS.md](PROGRESS.md): status, decisions, known limitations
