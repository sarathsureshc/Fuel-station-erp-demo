// Station master-data lookups: fuels, tanks, nozzles, prices, people.
import { db } from '../core/db.js';

export const fuels = () => db.filter('products', (p) => p.kind === 'fuel' && p.active !== false);
export const shopProducts = () => db.filter('products', (p) => p.kind !== 'fuel' && p.active !== false);
export const activeTanks = () => db.filter('tanks', (t) => t.active !== false);
export const activeNozzles = () => db.filter('nozzles', (n) => n.active !== false)
  .sort((a, b) => nozzleLabel(a).localeCompare(nozzleLabel(b), undefined, { numeric: true }));
export const tankOf = (nozzle) => db.get('tanks', nozzle.tankId);
export const productOfNozzle = (nozzle) => db.get('products', tankOf(nozzle)?.productId);

export function nozzleLabel(nozzle) {
  const d = db.get('dispensers', nozzle.dispenserId);
  return `${d?.code || 'D?'}-N${nozzle.number}`;
}

// Price effective at a moment (latest price whose effectiveFrom <= at).
export function priceAt(productId, at = new Date().toISOString()) {
  const list = db.filter('prices', (p) => p.productId === productId && p.effectiveFrom <= at)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return list[0]?.price ?? db.get('products', productId)?.price ?? 0;
}

export const employeeName = (id) => db.get('employees', id)?.name || '—';
export const userName = (id) => db.get('users', id)?.name || 'System';
export const productById = (id) => db.get('products', id);
export const productName = (id) => productById(id)?.name || '—';
export const customerName = (id) => db.get('customers', id)?.name || '—';
export const supplierName = (id) => db.get('suppliers', id)?.name || '—';
export const activeEmployees = () => db.filter('employees', (e) => e.status !== 'resigned');
export const forecourtStaff = () => activeEmployees().filter((e) => ['Attendant', 'Supervisor', 'Helper'].includes(e.designation));
export const cashiers = () => activeEmployees().filter((e) => ['Cashier', 'Supervisor', 'Manager'].includes(e.designation));
