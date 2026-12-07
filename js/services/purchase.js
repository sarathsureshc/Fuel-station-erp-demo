// Purchasing: purchase orders, goods receipt, supplier bills, payments and outstanding.
import { db } from '../core/db.js';
import { round2, sumBy, weightedAvgCost } from './calc.js';
import { moveStock } from './sales.js';
import { addDays, today } from '../core/time.js';

export const poTotal = (po) => sumBy(po.lines, (l) => l.qty * l.cost);
export const billsOf = (supplierId) => db.filter('supplierBills', (b) => b.supplierId === supplierId);
export const paymentsOf = (supplierId) => db.filter('supplierPayments', (p) => p.supplierId === supplierId);

export function supplierOutstanding(supplierId) {
  const s = db.get('suppliers', supplierId);
  return round2((s?.openingBalance || 0) + sumBy(billsOf(supplierId), (b) => b.amount) - sumBy(paymentsOf(supplierId), (p) => p.amount));
}

export function createPO({ supplierId, date = today(), lines, status = 'draft', expectedDate }) {
  if (!lines.length) throw new Error('Add at least one line');
  return db.insert('purchaseOrders', {
    number: db.nextNumber('PO'), date, supplierId, status, expectedDate: expectedDate || addDays(date, 2),
    lines: lines.map((l) => ({ productId: l.productId, qty: Number(l.qty), cost: Number(l.cost), receivedQty: 0 })),
  });
}

// Receive all outstanding quantities: stock in at new WAC, supplier bill, PO → received.
export function receivePO(poId, at = new Date().toISOString()) {
  const po = db.get('purchaseOrders', poId);
  if (!po || po.status === 'received' || po.status === 'closed') throw new Error('Purchase order already received');
  const supplier = db.get('suppliers', po.supplierId);
  let amount = 0;
  const lines = po.lines.map((l) => {
    const qty = l.qty - (l.receivedQty || 0);
    if (qty <= 0) return l;
    const p = db.get('products', l.productId);
    db.update('products', p.id, { cost: weightedAvgCost(p.stockQty || 0, p.cost, qty, l.cost) });
    moveStock(l.productId, qty, 'purchase', po.id, at, po.number);
    amount += qty * l.cost;
    return { ...l, receivedQty: l.qty };
  });
  const date = at.slice(0, 10);
  db.insert('supplierBills', {
    number: db.nextNumber('BILL'), supplierId: po.supplierId, date, dueDate: addDays(date, supplier?.termsDays || 14),
    amount: round2(amount), ref: po.number,
  });
  return db.update('purchaseOrders', po.id, { lines, status: 'received', receivedAt: at });
}

export function paySupplier({ supplierId, date = today(), amount, method = 'bank', ref = '' }) {
  if (!(amount > 0)) throw new Error('Amount must be greater than zero');
  return db.insert('supplierPayments', { supplierId, date, amount: round2(amount), method, ref });
}

export function supplierSummary(s) {
  const bills = billsOf(s.id);
  const overdue = bills.filter((b) => b.dueDate < today());
  return { outstanding: supplierOutstanding(s.id), bills: bills.length, lastBill: bills.map((b) => b.date).sort().at(-1) || null, hasOverdue: overdue.length > 0 };
}
