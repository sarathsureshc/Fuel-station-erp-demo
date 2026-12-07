// Orchestrates the demo seed: builds everything in memory, then writes each collection once.
import { db, SCHEMA_VERSION } from '../core/db.js';
import { createRandom, resetIds, sid } from './random.js';
import { buildMasters, buildPeople } from './masters.js';
import { buildRosters, buildHrEvents, buildTimesheets } from './hr.js';
import { buildOperations } from './operations.js';
import { buildFinance } from './finance.js';
import { seedPayroll } from './payroll.js';
import { today as todayStr, addDays, addMonths, monthOf } from '../core/time.js';

export async function seedDemo() {
  resetIds();
  db.clearAll();
  const rnd = createRandom();
  const today = todayStr();
  const start = addDays(today, -30);
  const prevMonth = addMonths(monthOf(today), -1);
  const hrStart = `${prevMonth}-01` < start ? `${prevMonth}-01` : start;

  const m = buildMasters(start);
  const people = buildPeople(hrStart);
  const rosters = buildRosters(people, hrStart, addDays(today, 13));
  const ev = buildHrEvents(people, people.users, rnd, hrStart);
  const lateToday = rosters.find((r) => r.date === today && r.template === 'Morning' && r.post === 'Nozzles D1–D2');
  const timesheets = buildTimesheets(rosters, ev, rnd, { lateTodayEmpId: lateToday?.employeeId, forgotEmpId: people.employees[1].id });
  const ops = buildOperations({ m, people, rosters, ev, rnd, start });
  const fin = buildFinance({ m, people, ops, start, rnd });

  const collections = {
    settings: m.settings, products: m.products, tanks: m.tanks, dispensers: m.dispensers, nozzles: m.nozzles, prices: ops.prices,
    paymentMethods: m.paymentMethods, suppliers: m.suppliers, customers: m.customers, vehicles: m.vehicles,
    employees: people.employees, users: people.users, leaveTypes: people.leaveTypes, incentiveRules: people.incentiveRules,
    expenseCategories: people.expenseCategories, bankAccounts: people.bankAccounts,
    rosters, timesheets, leaveRequests: ev.leaveRequests, holidays: ev.holidays, advances: ev.advances, payrollRuns: [],
    shifts: ops.shifts, sales: ops.sales, dips: ops.dips, fuelReceipts: ops.fuelReceipts, supplierBills: ops.supplierBills,
    stockMoves: ops.stockMoves, invoices: fin.invoices, customerPayments: fin.customerPayments, supplierPayments: fin.supplierPayments,
    purchaseOrders: fin.purchaseOrders, expenses: fin.expenses, bankTxns: fin.bankTxns, dayCloses: fin.dayCloses,
    auditLog: buildAudit(ops, people),
  };
  Object.entries(collections).forEach(([col, rows]) => db.replaceAll(col, rows));
  db.setMeta({
    schemaVersion: SCHEMA_VERSION, seededAt: new Date().toISOString(), session: null, closedUntil: addDays(today, -2),
    counters: { RC: ops.counters.RC, SH: ops.counters.SH, FR: ops.counters.FR, BILL: fin.counters.BILL, INV: fin.counters.INV, PO: fin.counters.PO },
  });
  await seedPayroll(prevMonth, people);
}

function buildAudit(ops, people) {
  const manager = people.users[1];
  const entries = [
    ...ops.shifts.filter((s) => s.approvedAt).slice(-12).map((s) => ({ at: s.approvedAt, action: 'approve', collection: 'shifts', recordId: s.id, summary: s.number })),
    ...ops.prices.filter((p) => p.changedBy).map((p) => ({ at: p.effectiveFrom, action: 'create', collection: 'prices', recordId: p.id, summary: `Price change → ${p.price}` })),
    ...ops.fuelReceipts.slice(-5).map((r) => ({ at: r.at, action: 'create', collection: 'fuelReceipts', recordId: r.id, summary: r.number })),
  ];
  return entries.sort((a, b) => a.at.localeCompare(b.at)).map((e) => ({ id: sid('aud'), userId: manager.id, ...e }));
}
