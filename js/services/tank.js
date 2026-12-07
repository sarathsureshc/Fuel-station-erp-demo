// Wet stock: tank stock, dips, deliveries (receipts) and daily reconciliation.
import { db } from '../core/db.js';
import { round2, nozzleLitres, dipToLitres, variancePct, weightedAvgCost, sumBy } from './calc.js';
import { addDays, dateOf } from '../core/time.js';

const nozzleTank = (nozzleId) => db.get('nozzles', nozzleId)?.tankId;

export function shiftLitresByTank(shift) {
  const out = {};
  shift.readings.forEach((r) => {
    const t = nozzleTank(r.nozzleId);
    out[t] = round2((out[t] || 0) + nozzleLitres(r));
  });
  return out;
}

const countedShifts = () => db.filter('shifts', (s) => s.status !== 'open');
export const meterSales = (tankId, date) => sumBy(countedShifts().filter((s) => s.date === date), (s) => shiftLitresByTank(s)[tankId] || 0);
export const receiptsOn = (tankId, date) => db.filter('fuelReceipts', (r) => r.tankId === tankId && r.date === date);
export const lastDip = (tankId) => db.filter('dips', (d) => d.tankId === tankId).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
export const dipOn = (tankId, date) => db.filter('dips', (d) => d.tankId === tankId && d.date === date).sort((a, b) => a.at.localeCompare(b.at))[0] || null;

// Current book stock = last dip + receipts since − meter sales of shifts closed since.
export function tankStock(tank) {
  const dip = lastDip(tank.id);
  if (!dip) return 0;
  const received = sumBy(db.filter('fuelReceipts', (r) => r.tankId === tank.id && r.at >= dip.at), (r) => r.receivedLitres);
  const sold = sumBy(countedShifts().filter((s) => s.openedAt >= dip.at), (s) => shiftLitresByTank(s)[tank.id] || 0);
  return round2(Math.max(0, dip.litres + received - sold));
}

export function avgDailySales(tankId, days = 7, until = dateOf(new Date().toISOString())) {
  let total = 0;
  for (let i = 1; i <= days; i++) total += meterSales(tankId, addDays(until, -i));
  return round2(total / days);
}

export function daysOfCover(tank) {
  const avg = avgDailySales(tank.id);
  return avg ? round2(tankStock(tank) / avg) : null;
}

export function recordDip({ tankId, dipMm, waterMm = 0, at = new Date().toISOString(), note = '' }) {
  const tank = db.get('tanks', tankId);
  if (!tank) throw new Error('Select a tank');
  const litres = dipToLitres(tank.calibration, dipMm);
  if (litres > tank.capacity) throw new Error('Dip exceeds tank capacity');
  return db.insert('dips', { tankId, at, date: dateOf(at), dipMm, litres, waterMm, by: db.meta().session, note });
}

// Delivery: received = (after − before) + sales during decanting. Updates WAC and creates a supplier bill.
export function recordReceipt({ tankId, supplierId, invoiceNo, tankerNo, invoicedLitres, dipBeforeMm, dipAfterMm, salesDuring = 0, costPerLitre, at = new Date().toISOString(), density = null }) {
  const tank = db.get('tanks', tankId);
  const before = dipToLitres(tank.calibration, dipBeforeMm);
  const after = dipToLitres(tank.calibration, dipAfterMm);
  const receivedLitres = round2(after - before + salesDuring);
  const shortage = round2(invoicedLitres - receivedLitres);
  const product = db.get('products', tank.productId);
  const stockBefore = tankStock(tank);
  db.update('products', product.id, { cost: weightedAvgCost(stockBefore, product.cost, receivedLitres, costPerLitre) });
  const rec = db.insert('fuelReceipts', {
    number: db.nextNumber('FR'), at, date: dateOf(at), tankId, supplierId, invoiceNo, tankerNo, invoicedLitres,
    dipBeforeMm, dipAfterMm, beforeLitres: before, afterLitres: after, salesDuring, receivedLitres, shortage, costPerLitre, density,
  });
  const supplier = db.get('suppliers', supplierId);
  db.insert('supplierBills', {
    number: db.nextNumber('BILL'), supplierId, date: rec.date, dueDate: addDays(rec.date, supplier?.termsDays || 7),
    amount: round2(invoicedLitres * costPerLitre), ref: `${rec.number} · Inv ${invoiceNo}`,
  });
  return rec;
}

// Daily reconciliation for one tank. Opening = morning dip of the date, closing = morning dip of next date.
export function reconciliation(tankId, date) {
  const opening = dipOn(tankId, date);
  const closing = dipOn(tankId, addDays(date, 1));
  const receipts = sumBy(receiptsOn(tankId, date), (r) => r.receivedLitres);
  const sales = meterSales(tankId, date);
  if (!opening) return { date, tankId, opening: null, receipts, sales, book: null, closing: closing?.litres ?? null, variance: null, pct: null, status: 'nodata' };
  const book = round2(opening.litres + receipts - sales);
  if (!closing) return { date, tankId, opening: opening.litres, receipts, sales, book, closing: null, variance: null, pct: null, status: 'pending' };
  const variance = round2(closing.litres - book);
  const pct = variancePct(variance, sales);
  const tol = db.settings().varianceTolerancePct ?? 0.5;
  return { date, tankId, opening: opening.litres, receipts, sales, book, closing: closing.litres, variance, pct, status: Math.abs(pct) <= tol ? 'ok' : 'out' };
}
