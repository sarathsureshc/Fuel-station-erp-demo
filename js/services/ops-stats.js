// Operations aggregations for dashboard and reports: per-shift fuel, per-day figures, series.
import { db } from '../core/db.js';
import { round2, nozzleLitres, sumBy } from './calc.js';
import { productOfNozzle } from './station.js';
import { liveSales, saleTotal, saleCost, creditAmount, paidBy } from './sales.js';
import { dateOf, dateRange, addDays } from '../core/time.js';

let index = null;
db.on((e) => { if (e.col === 'sales') index = null; });

export function salesByDate(date) {
  if (!index) {
    index = new Map();
    liveSales().forEach((s) => {
      const d = dateOf(s.at);
      if (!index.has(d)) index.set(d, []);
      index.get(d).push(s);
    });
  }
  return index.get(date) || [];
}

const lockedPrice = (shift, pid) => shift.prices.find((p) => p.productId === pid)?.price || 0;

// Meter fuel per product for a shift with closing readings.
export function shiftFuel(shift) {
  const out = {};
  shift.readings.forEach((r) => {
    const p = productOfNozzle(db.get('nozzles', r.nozzleId));
    if (!p) return;
    const l = nozzleLitres(r);
    const o = (out[p.id] ||= { litres: 0, amount: 0 });
    o.litres = round2(o.litres + l);
    o.amount = round2(o.amount + l * lockedPrice(shift, p.id));
  });
  return out;
}

// Open shift: project litres from the average of the last 7 shifts of the same template.
function estimateOpen(shift) {
  const past = db.filter('shifts', (s) => s.template === shift.template && s.status !== 'open')
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt)).slice(0, 7);
  const share = Math.max(0, Math.min(1, (Date.now() - new Date(shift.openedAt)) / (8 * 3600000)));
  const out = {};
  past.forEach((s) => Object.entries(shiftFuel(s)).forEach(([pid, v]) => {
    const o = (out[pid] ||= { litres: 0, amount: 0 });
    o.litres += (v.litres / past.length) * share;
  }));
  Object.entries(out).forEach(([pid, o]) => {
    o.litres = round2(o.litres);
    o.amount = round2(o.litres * lockedPrice(shift, pid));
  });
  return out;
}

export const fuelOfShift = (shift) => (shift.status === 'open' ? estimateOpen(shift) : shiftFuel(shift));

export function dayFuel(date) {
  const shifts = db.filter('shifts', (s) => s.date === date);
  const byProduct = {};
  shifts.forEach((s) => Object.entries(fuelOfShift(s)).forEach(([pid, v]) => {
    const o = (byProduct[pid] ||= { litres: 0, amount: 0 });
    o.litres = round2(o.litres + v.litres);
    o.amount = round2(o.amount + v.amount);
  }));
  const vals = Object.values(byProduct);
  return { byProduct, litres: sumBy(vals, (v) => v.litres), amount: sumBy(vals, (v) => v.amount), estimated: shifts.some((s) => s.status === 'open') };
}

const METHODS = ['card', 'mobile', 'credit', 'fleet'];

export function dayFigures(date) {
  const fuel = dayFuel(date);
  const sales = salesByDate(date);
  const shop = sales.filter((s) => s.type === 'shop');
  const shopAmount = sumBy(shop, saleTotal);
  const nonCash = Object.fromEntries(METHODS.map((m) => [m, sumBy(sales, (s) => paidBy(s, m))]));
  const total = round2(fuel.amount + shopAmount);
  const nonCashTotal = sumBy(Object.values(nonCash), (v) => v);
  const fuelMargin = sumBy(Object.entries(fuel.byProduct), ([pid, v]) => v.litres * (v.amount / (v.litres || 1) - (db.get('products', pid)?.cost || 0)));
  return {
    date, fuel, shopAmount, shopMargin: round2(shopAmount - sumBy(shop, saleCost)), credit: sumBy(sales, creditAmount),
    nonCash, cash: round2(total - nonCashTotal), total, margin: round2(fuelMargin + shopAmount - sumBy(shop, saleCost)), count: sales.length,
  };
}

export const daySeries = (days, end) => dateRange(addDays(end, -(days - 1)), end).map(dayFigures);

// POS-recorded sales value per hour (0–23).
export function hourly(date) {
  const bins = Array(24).fill(0);
  salesByDate(date).forEach((s) => { bins[new Date(s.at).getHours()] += saleTotal(s); });
  return bins.map(round2);
}
