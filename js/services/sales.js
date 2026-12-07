// Sales: totals, creation (with stock + credit checks), void.
import { db } from '../core/db.js';
import { round2, sumBy } from './calc.js';
import { outstanding } from './credit.js';
import { isLocked } from './day-close.js';
import { dateOf } from '../core/time.js';

export const PAYMENT_METHODS = [
  { key: 'cash', label: 'Cash', icon: 'cash' },
  { key: 'card', label: 'Card', icon: 'card' },
  { key: 'mobile', label: 'Mobile / UPI', icon: 'phone' },
  { key: 'credit', label: 'Credit account', icon: 'idcard' },
  { key: 'fleet', label: 'Fleet card', icon: 'truck' },
];
export const CREDIT_METHODS = ['credit', 'fleet'];
export const methodLabel = (k) => PAYMENT_METHODS.find((m) => m.key === k)?.label || k;

export const lineTotal = (l) => round2(l.qty * l.price - (l.discount || 0));
export const saleTotal = (sale) => sumBy(sale.lines, lineTotal);
export const saleCost = (sale) => sumBy(sale.lines, (l) => l.qty * (l.cost || 0));
export const saleLitres = (sale) => (sale.type === 'fuel' ? sumBy(sale.lines, (l) => l.qty) : 0);
export const creditAmount = (sale) => sumBy(sale.payments.filter((p) => CREDIT_METHODS.includes(p.method)), (p) => p.amount);
export const paidBy = (sale, method) => sumBy(sale.payments.filter((p) => p.method === method), (p) => p.amount);
export const liveSales = () => db.filter('sales', (s) => s.status !== 'void');
export const salesOn = (date) => liveSales().filter((s) => dateOf(s.at) === date);

// Returns { ok, error, overLimit } before saving a credit sale.
export function checkCredit(customerId, amount) {
  const c = db.get('customers', customerId);
  if (!c) return { ok: false, error: 'Select a customer' };
  const after = outstanding(customerId) + amount;
  if (c.creditLimit && after > c.creditLimit) return { ok: false, overLimit: true, error: `Credit limit exceeded (limit ${c.creditLimit}, after sale ${round2(after)})` };
  return { ok: true };
}

export function createSale({ type, lines, payments, shiftId, attendantId, customerId, vehicleId, odometer, driver, at }) {
  const when = at || new Date().toISOString();
  if (isLocked(dateOf(when))) throw new Error('This day is closed. Sales cannot be added.');
  const total = round2(lines.reduce((s, l) => s + lineTotal(l), 0));
  const paid = round2(payments.reduce((s, p) => s + p.amount, 0));
  if (Math.abs(total - paid) > 0.01) throw new Error('Payments must equal the sale total');
  const sale = db.insert('sales', {
    number: db.nextNumber('RC', 5), at: when, shiftId, attendantId, type, lines, payments,
    customerId: customerId || null, vehicleId: vehicleId || null, odometer: odometer || null, driver: driver || '', status: 'done',
  });
  if (type === 'shop') lines.forEach((l) => moveStock(l.productId, -l.qty, 'sale', sale.id, when));
  return sale;
}

export function moveStock(productId, qtyDelta, type, refId, at = new Date().toISOString(), note = '') {
  const p = db.get('products', productId);
  if (!p || p.kind === 'fuel') return;
  db.update('products', p.id, { stockQty: round2((p.stockQty || 0) + qtyDelta) });
  db.insert('stockMoves', { productId, date: at, type, qty: qtyDelta, cost: p.cost, refId, note });
}

export function voidSale(saleId, reason) {
  const sale = db.get('sales', saleId);
  if (!sale || sale.status === 'void') return;
  if (isLocked(dateOf(sale.at))) throw new Error('This day is closed.');
  if (sale.invoiceId) throw new Error('Sale is already invoiced.');
  db.update('sales', saleId, { status: 'void', voidReason: reason }, 'void');
  if (sale.type === 'shop') sale.lines.forEach((l) => moveStock(l.productId, l.qty, 'return', sale.id, new Date().toISOString(), `Void ${sale.number}`));
}
