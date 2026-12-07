// Derived cash book, bank book and profit & loss. Nothing here is stored.
import { db } from '../core/db.js';
import { round2, sumBy, groupBy, taxIncluded } from './calc.js';
import { liveSales, saleTotal, saleCost } from './sales.js';
import { shiftTotals } from './shift.js';
import { dateOf, monthDays, daysBetween } from '../core/time.js';
import { customerName, supplierName, employeeName } from './station.js';

const name = (col, id) => db.get(col, id)?.name || '—';
const catName = (id) => name('expenseCategories', id);

function payrollPayments(mode) {
  return db.all('payrollRuns').flatMap((run) => (run.lines || [])
    .filter((l) => l.paidAt && (l.payMode || 'cash') === mode)
    .map((l) => ({ date: dateOf(l.paidAt), type: 'Payroll', ref: `${run.month} · ${employeeName(l.employeeId)}`, amount: l.net })));
}

export function cashEntries() {
  const rows = [
    ...db.filter('shifts', (s) => s.status !== 'open').map((s) => ({ date: s.date, type: 'Shift cash', ref: `${s.number} · ${s.template}`, in: sumBy(s.settlements || [], (x) => x.counted), out: 0, link: `/shifts/${s.id}` })),
    ...db.filter('customerPayments', (p) => p.method === 'cash').map((p) => ({ date: p.date, type: 'Customer receipt', ref: customerName(p.customerId), in: p.amount, out: 0 })),
    ...db.filter('expenses', (e) => e.paidFrom === 'cash' || e.paidFrom === 'till').map((e) => ({ date: e.date, type: 'Expense', ref: `${catName(e.categoryId)} · ${e.note || ''}`, in: 0, out: e.amount })),
    ...db.filter('supplierPayments', (p) => p.method === 'cash').map((p) => ({ date: p.date, type: 'Supplier payment', ref: supplierName(p.supplierId), in: 0, out: p.amount })),
    ...payrollPayments('cash').map((p) => ({ ...p, in: 0, out: p.amount })),
    ...db.all('advances').map((a) => ({ date: a.date, type: a.type === 'loan' ? 'Staff loan' : 'Salary advance', ref: employeeName(a.employeeId), in: 0, out: a.amount })),
    ...db.filter('bankTxns', (t) => t.type === 'deposit').map((t) => ({ date: t.date, type: 'Bank deposit', ref: t.ref, in: 0, out: t.amount })),
    ...db.filter('bankTxns', (t) => t.type === 'withdrawal').map((t) => ({ date: t.date, type: 'Bank withdrawal', ref: t.ref, in: t.amount, out: 0 })),
  ];
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

export function bankEntries() {
  const opening = sumBy(db.all('bankAccounts'), (a) => a.openingBalance);
  const txIn = { deposit: 'Cash deposit', settlement: 'Card / mobile settlement', withdrawal: null, charge: null };
  const rows = [
    ...db.all('bankTxns').map((t) => ({ date: t.date, type: txIn[t.type] || (t.type === 'charge' ? 'Bank charges' : 'Withdrawal'), ref: t.ref, in: txIn[t.type] ? t.amount : 0, out: txIn[t.type] ? 0 : t.amount })),
    ...db.filter('customerPayments', (p) => p.method !== 'cash').map((p) => ({ date: p.date, type: 'Customer receipt', ref: `${customerName(p.customerId)} · ${p.method}`, in: p.amount, out: 0 })),
    ...db.filter('supplierPayments', (p) => p.method !== 'cash').map((p) => ({ date: p.date, type: 'Supplier payment', ref: `${supplierName(p.supplierId)} · ${p.ref || ''}`, in: 0, out: p.amount })),
    ...db.filter('expenses', (e) => e.paidFrom === 'bank').map((e) => ({ date: e.date, type: 'Expense', ref: `${catName(e.categoryId)} · ${e.note || ''}`, in: 0, out: e.amount })),
    ...payrollPayments('bank').map((p) => ({ ...p, in: 0, out: p.amount })),
  ];
  return { opening, rows: rows.sort((a, b) => a.date.localeCompare(b.date)) };
}

// Running balance for a period: { opening, rows (with balance), closing, totalIn, totalOut }
export function book(entries, openingBalance, from, to) {
  const before = entries.filter((r) => r.date < from);
  let bal = round2(openingBalance + sumBy(before, (r) => r.in) - sumBy(before, (r) => r.out));
  const opening = bal;
  const rows = entries.filter((r) => r.date >= from && r.date <= to).map((r) => ({ ...r, balance: (bal = round2(bal + r.in - r.out)) }));
  return { opening, rows, closing: bal, totalIn: sumBy(rows, (r) => r.in), totalOut: sumBy(rows, (r) => r.out) };
}

export const cashBook = (from, to) => book(cashEntries(), db.settings().openingCash || 0, from, to);
export const bankBook = (from, to) => {
  const { opening, rows } = bankEntries();
  return book(rows, opening, from, to);
};
export const cashBalance = () => {
  const rows = cashEntries();
  return round2((db.settings().openingCash || 0) + sumBy(rows, (r) => r.in) - sumBy(rows, (r) => r.out));
};
export const bankBalance = () => {
  const { opening, rows } = bankEntries();
  return round2(opening + sumBy(rows, (r) => r.in) - sumBy(rows, (r) => r.out));
};

// Payroll cost pro-rated for the days of each run's month that fall inside the period.
function payrollCost(from, to) {
  return sumBy(db.all('payrollRuns'), (run) => {
    const days = monthDays(run.month);
    const inside = days.filter((d) => d >= from && d <= to).length;
    return inside ? (sumBy(run.lines || [], (l) => l.gross) * inside) / days.length : 0;
  });
}

export function profitLoss(from, to) {
  const shifts = db.filter('shifts', (s) => s.status !== 'open' && s.date >= from && s.date <= to);
  const totals = shifts.map(shiftTotals);
  const fuelRevenue = sumBy(totals, (t) => t.fuelAmount);
  const fuelCogs = sumBy(totals, (t) => Object.entries(t.litresByProduct).reduce((a, [pid, l]) => a + l * (db.get('products', pid)?.cost || 0), 0));
  const fuelTax = sumBy(totals, (t) => Object.entries(t.amountByProduct).reduce((a, [pid, amt]) => a + taxIncluded(amt, db.get('products', pid)?.taxRate || 0), 0));
  const shop = liveSales().filter((s) => s.type === 'shop' && dateOf(s.at) >= from && dateOf(s.at) <= to);
  const shopRevenue = sumBy(shop, saleTotal);
  const shopCogs = sumBy(shop, saleCost);
  const shopTax = sumBy(shop, (s) => s.lines.reduce((a, l) => a + taxIncluded(l.qty * l.price - (l.discount || 0), l.taxRate || 0), 0));
  const expenses = db.filter('expenses', (e) => e.date >= from && e.date <= to);
  const byCategory = Object.entries(groupBy(expenses, (e) => catName(e.categoryId))).map(([label, rows]) => ({ label, amount: sumBy(rows, (r) => r.amount) }))
    .sort((a, b) => b.amount - a.amount);
  const merchantFees = sumBy(db.filter('bankTxns', (t) => t.type === 'charge' && t.date >= from && t.date <= to), (t) => t.amount);
  if (merchantFees) byCategory.push({ label: 'Card merchant fees', amount: merchantFees });
  const payroll = round2(payrollCost(from, to));
  const grossSales = round2(fuelRevenue + shopRevenue);
  const tax = round2(fuelTax + shopTax);
  const netSales = round2(grossSales - tax);
  const cogs = round2(fuelCogs + shopCogs);
  const grossProfit = round2(netSales - cogs);
  const opex = round2(sumBy(byCategory, (c) => c.amount) + payroll);
  return {
    from, to, days: daysBetween(from, to) + 1, fuelRevenue, shopRevenue, grossSales, tax, netSales, fuelCogs, shopCogs, cogs, grossProfit,
    expenses: byCategory, payroll, opex, net: round2(grossProfit - opex), marginPct: netSales ? round2((grossProfit / netSales) * 100) : 0,
  };
}
