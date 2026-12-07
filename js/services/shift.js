// Shift lifecycle: open → close (readings + cash count) → approve. Totals and per-employee settlement.
import { db } from '../core/db.js';
import { round2, nozzleLitres, sumBy } from './calc.js';
import { priceAt, productOfNozzle, fuels } from './station.js';
import { saleTotal, paidBy } from './sales.js';
import { punch } from './hr/timesheet.js';
import { isLocked } from './day-close.js';

export const shiftTemplates = () => db.settings().shiftTemplates || [];
export const openShifts = () => db.filter('shifts', (s) => s.status === 'open');
export const currentShift = () => openShifts().sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0] || null;
// Cash differences within this many currency units are normal counting noise, not exceptions.
export const cashTolerance = () => db.settings().cashTolerance ?? 200;
export const isCashException = (v) => v !== null && v !== undefined && Math.abs(v) > cashTolerance();
export const shiftSales = (shiftId) => db.filter('sales', (s) => s.shiftId === shiftId && s.status !== 'void');
const NON_CASH = ['card', 'mobile', 'credit', 'fleet'];

export function openShift({ date, template, cashierId, assignments, openingFloat = 0, at = new Date().toISOString(), autoPunch = true }) {
  if (isLocked(date)) throw new Error('This day is closed.');
  const busy = new Set(openShifts().flatMap((s) => s.readings.map((r) => r.nozzleId)));
  if (assignments.some((a) => busy.has(a.nozzleId))) throw new Error('A selected nozzle is already in an open shift');
  const readings = assignments.map((a) => ({
    nozzleId: a.nozzleId, attendantId: a.attendantId, opening: db.get('nozzles', a.nozzleId).totaliser, closing: null, testLitres: 0,
  }));
  const prices = fuels().map((p) => ({ productId: p.id, price: priceAt(p.id, at) }));
  const shift = db.insert('shifts', {
    number: db.nextNumber('SH'), date, template, status: 'open', openedAt: at, openedBy: db.meta().session,
    cashierId, openingFloat, prices, readings, settlements: [], closedAt: null, approvedAt: null,
  });
  if (autoPunch) staffOf(shift).forEach((id) => punch(id, 'in', at, 'shift', { onlyIfOut: true }));
  return shift;
}

export const staffOf = (shift) => [...new Set([...shift.readings.map((r) => r.attendantId), shift.cashierId].filter(Boolean))];
const lockedPrice = (shift, productId) => shift.prices.find((p) => p.productId === productId)?.price ?? priceAt(productId, shift.openedAt);

function nozzleRows(shift) {
  return shift.readings.map((r) => {
    const product = productOfNozzle(db.get('nozzles', r.nozzleId));
    const litres = nozzleLitres(r);
    const price = lockedPrice(shift, product?.id);
    return { ...r, productId: product?.id, litres, price, amount: round2(litres * price) };
  });
}

function employeeRows(shift, perNozzle, sales) {
  return staffOf(shift).map((employeeId) => {
    const fuelAmount = sumBy(perNozzle.filter((n) => n.attendantId === employeeId), (n) => n.amount);
    const own = sales.filter((s) => s.attendantId === employeeId);
    const shopAmount = sumBy(own.filter((s) => s.type === 'shop'), saleTotal);
    const ownNonCash = sumBy(own, (s) => NON_CASH.reduce((a, m) => a + paidBy(s, m), 0));
    const expected = round2(fuelAmount + shopAmount - ownNonCash);
    const st = (shift.settlements || []).find((x) => x.employeeId === employeeId);
    const counted = st?.counted ?? null;
    return { employeeId, fuelAmount, shopAmount, nonCash: ownNonCash, expected, counted, variance: counted === null ? null : round2(counted - expected) };
  });
}

export function shiftTotals(shift) {
  const sales = shiftSales(shift.id);
  const perNozzle = nozzleRows(shift);
  const litresByProduct = {};
  const amountByProduct = {};
  perNozzle.forEach((n) => {
    litresByProduct[n.productId] = round2((litresByProduct[n.productId] || 0) + n.litres);
    amountByProduct[n.productId] = round2((amountByProduct[n.productId] || 0) + n.amount);
  });
  const perEmployee = employeeRows(shift, perNozzle, sales);
  const nonCash = Object.fromEntries(NON_CASH.map((m) => [m, sumBy(sales, (s) => paidBy(s, m))]));
  const fuelAmount = sumBy(perNozzle, (n) => n.amount);
  const shopAmount = sumBy(sales.filter((s) => s.type === 'shop'), saleTotal);
  const nonCashTotal = sumBy(Object.values(nonCash), (v) => v);
  const expectedCash = round2(fuelAmount + shopAmount - nonCashTotal);
  const countedCash = perEmployee.length && perEmployee.every((p) => p.counted !== null) ? sumBy(perEmployee, (p) => p.counted) : null;
  return {
    perNozzle, litresByProduct, amountByProduct, litres: sumBy(perNozzle, (n) => n.litres), fuelAmount, shopAmount,
    total: round2(fuelAmount + shopAmount), nonCash, nonCashTotal, expectedCash, countedCash,
    variance: countedCash === null ? null : round2(countedCash - expectedCash), perEmployee, salesCount: sales.length,
  };
}

// closings: { [nozzleId]: { closing, testLitres } }, counted: { [employeeId]: amount }
export function closeShift(shiftId, { closings, counted, at = new Date().toISOString(), autoPunch = true }) {
  const shift = db.get('shifts', shiftId);
  if (shift.status !== 'open') throw new Error('Shift is not open');
  const readings = shift.readings.map((r) => {
    const c = closings[r.nozzleId];
    if (!c || c.closing === null || c.closing === undefined) throw new Error('Enter every closing reading');
    if (c.closing < r.opening) throw new Error('Closing reading cannot be below opening');
    return { ...r, closing: c.closing, testLitres: c.testLitres || 0 };
  });
  const settlements = staffOf(shift).map((employeeId) => ({ employeeId, counted: round2(counted[employeeId] || 0) }));
  const updated = db.update('shifts', shiftId, { readings, settlements, status: 'pending', closedAt: at }, 'close');
  readings.forEach((r) => db.update('nozzles', r.nozzleId, { totaliser: r.closing }));
  if (autoPunch) staffOf(shift).forEach((id) => punch(id, 'out', at, 'shift', { onlyIfIn: true }));
  return updated;
}

export function approveShift(shiftId, at = new Date().toISOString()) {
  const shift = db.get('shifts', shiftId);
  if (shift.status !== 'pending') throw new Error('Only closed shifts awaiting approval can be approved');
  const t = shiftTotals(shift);
  const snapshot = {
    litres: t.litres, fuelAmount: t.fuelAmount, shopAmount: t.shopAmount, total: t.total, nonCash: t.nonCash,
    expectedCash: t.expectedCash, countedCash: t.countedCash, variance: t.variance,
    perEmployee: t.perEmployee.map(({ employeeId, expected, counted, variance }) => ({ employeeId, expected, counted, variance })),
  };
  return db.update('shifts', shiftId, { status: 'closed', approvedAt: at, approvedBy: db.meta().session, snapshot }, 'approve');
}

export const shiftHours = (shift) => round2(((shift.closedAt ? new Date(shift.closedAt) : new Date()) - new Date(shift.openedAt)) / 3600000);
