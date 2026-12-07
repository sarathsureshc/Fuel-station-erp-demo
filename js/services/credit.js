// Credit customers: ledger, outstanding, FIFO ageing, invoicing, payments.
import { db } from '../core/db.js';
import { round2, sumBy, ageBucket, AGE_BUCKETS } from './calc.js';
import { creditAmount, liveSales } from './sales.js';
import { today, daysBetween, addDays, dateOf } from '../core/time.js';

const creditSalesOf = (customerId) => liveSales().filter((s) => s.customerId === customerId && creditAmount(s) > 0);
const paymentsOf = (customerId) => db.filter('customerPayments', (p) => p.customerId === customerId);

export function outstanding(customerId) {
  const c = db.get('customers', customerId);
  const charges = sumBy(creditSalesOf(customerId), creditAmount);
  const paid = sumBy(paymentsOf(customerId), (p) => p.amount);
  return round2((c?.openingBalance || 0) + charges - paid);
}

// Chronological ledger with running balance.
export function ledger(customerId) {
  const c = db.get('customers', customerId);
  const rows = [
    ...creditSalesOf(customerId).map((s) => ({ date: s.at, type: 'Sale', ref: s.number, debit: creditAmount(s), credit: 0, vehicleId: s.vehicleId })),
    ...paymentsOf(customerId).map((p) => ({ date: p.date, type: 'Payment', ref: `${p.method}${p.ref ? ` · ${p.ref}` : ''}`, debit: 0, credit: p.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  let bal = c?.openingBalance || 0;
  const opening = { date: c?.createdAt || '', type: 'Opening balance', ref: '', debit: bal, credit: 0, balance: bal };
  return [opening, ...rows.map((r) => ({ ...r, balance: (bal = round2(bal + r.debit - r.credit)) }))];
}

// FIFO: payments clear the oldest charges first; the rest is aged by charge date.
export function ageing(customerId, asOf = today()) {
  const c = db.get('customers', customerId);
  const charges = [
    { date: addDays(asOf, -45), amount: c?.openingBalance || 0 },
    ...creditSalesOf(customerId).map((s) => ({ date: dateOf(s.at), amount: creditAmount(s) })),
  ].filter((x) => x.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  let paid = sumBy(paymentsOf(customerId), (p) => p.amount);
  const buckets = Object.fromEntries(AGE_BUCKETS.map((b) => [b, 0]));
  charges.forEach((ch) => {
    const cleared = Math.min(paid, ch.amount);
    paid -= cleared;
    const left = ch.amount - cleared;
    if (left > 0) buckets[ageBucket(daysBetween(ch.date, asOf))] += left;
  });
  Object.keys(buckets).forEach((k) => { buckets[k] = round2(buckets[k]); });
  return buckets;
}

export const unbilledSales = (customerId, to = today()) => creditSalesOf(customerId)
  .filter((s) => !s.invoiceId && dateOf(s.at) <= to);

export function createInvoice(customerId, to = today()) {
  const sales = unbilledSales(customerId, to);
  if (!sales.length) throw new Error('No unbilled credit sales for this customer');
  const c = db.get('customers', customerId);
  const dates = sales.map((s) => dateOf(s.at)).sort();
  const amount = sumBy(sales, creditAmount);
  const tax = sumBy(sales, (s) => s.lines.reduce((t, l) => t + (l.qty * l.price * (l.taxRate || 0)) / (100 + (l.taxRate || 0)), 0) * (creditAmount(s) / (s.lines.reduce((a, l) => a + l.qty * l.price, 0) || 1)));
  const inv = db.insert('invoices', {
    number: db.nextNumber('INV'), customerId, date: to, dueDate: addDays(to, c?.termsDays || 15),
    periodFrom: dates[0], periodTo: dates.at(-1), saleIds: sales.map((s) => s.id), amount, tax,
  });
  sales.forEach((s) => db.update('sales', s.id, { invoiceId: inv.id }));
  return inv;
}

// Invoice paid status via FIFO allocation of all payments (after opening balance).
export function invoiceStatus(invoice) {
  const c = db.get('customers', invoice.customerId);
  const invoices = db.filter('invoices', (i) => i.customerId === invoice.customerId).sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  let pool = sumBy(paymentsOf(invoice.customerId), (p) => p.amount) - (c?.openingBalance || 0);
  for (const inv of invoices) {
    const applied = Math.max(0, Math.min(pool, inv.amount));
    pool -= applied;
    if (inv.id === invoice.id) {
      const due = round2(inv.amount - applied);
      if (due <= 0.01) return { status: 'paid', due: 0 };
      if (inv.dueDate < today()) return { status: 'overdue', due };
      return { status: applied > 0 ? 'partial' : 'open', due };
    }
  }
  return { status: 'open', due: invoice.amount };
}

export function receivePayment({ customerId, date, amount, method, ref }) {
  if (!(amount > 0)) throw new Error('Amount must be greater than zero');
  return db.insert('customerPayments', { customerId, date, amount: round2(amount), method, ref: ref || '' });
}

export function customerSummary(c) {
  const out = outstanding(c.id);
  return { outstanding: out, overLimit: c.creditLimit > 0 && out > c.creditLimit, utilisation: c.creditLimit ? round2((out / c.creditLimit) * 100) : 0 };
}
