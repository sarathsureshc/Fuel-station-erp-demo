// Staff sales performance per employee per day: litres, amounts, transactions, short/excess, incentives.
import { db } from '../../core/db.js';
import { dateRange } from '../../core/time.js';
import { round2, nozzleLitres, groupBy } from '../calc.js';
import { productOfNozzle } from '../station.js';
import { saleTotal, creditAmount } from '../sales.js';
import { shiftTotals } from '../shift.js';
import { daySummary } from './timesheet.js';

// One pass over shifts and sales for a date range, reused by every per-day lookup.
export function buildIndex(from, to) {
  const shifts = db.filter('shifts', (s) => s.date >= from && s.date <= to);
  const shiftIds = new Set(shifts.map((s) => s.id));
  const sales = groupBy(db.filter('sales', (s) => s.status !== 'void' && shiftIds.has(s.shiftId)), (s) => s.shiftId);
  const variances = {};
  shifts.filter((s) => s.status !== 'open').forEach((s) => {
    const per = s.snapshot?.perEmployee || shiftTotals(s).perEmployee;
    per.forEach((p) => { if (p.variance !== null) variances[`${s.id}|${p.employeeId}`] = p.variance; });
  });
  return { shifts: groupBy(shifts, (s) => s.date), sales, variances };
}

const priceIn = (shift, productId) => shift.prices.find((p) => p.productId === productId)?.price || 0;

export function staffDay(employeeId, date, idx, withHours = true) {
  const out = { employeeId, date, litres: 0, litresByProduct: {}, fuelAmount: 0, shopAmount: 0, transactions: 0, creditSales: 0, variance: 0, shifts: 0, worked: 0 };
  (idx.shifts[date] || []).forEach((shift) => {
    const mine = shift.readings.filter((r) => r.attendantId === employeeId);
    const own = (idx.sales[shift.id] || []).filter((s) => s.attendantId === employeeId);
    if (!mine.length && !own.length && shift.cashierId !== employeeId) return;
    out.shifts++;
    mine.forEach((r) => {
      const pid = productOfNozzle(db.get('nozzles', r.nozzleId))?.id;
      const l = nozzleLitres(r);
      out.litres += l;
      out.litresByProduct[pid] = round2((out.litresByProduct[pid] || 0) + l);
      out.fuelAmount += l * priceIn(shift, pid);
    });
    own.forEach((s) => {
      out.transactions++;
      if (s.type === 'shop') out.shopAmount += saleTotal(s);
      out.creditSales += creditAmount(s);
    });
    out.variance += idx.variances[`${shift.id}|${employeeId}`] || 0;
  });
  if (withHours) out.worked = daySummary(employeeId, date).worked;
  ['litres', 'fuelAmount', 'shopAmount', 'creditSales', 'variance'].forEach((k) => { out[k] = round2(out[k]); });
  out.total = round2(out.fuelAmount + out.shopAmount);
  out.perHour = out.worked ? round2(out.total / out.worked) : 0;
  return out;
}

const rulesFor = (emp) => db.filter('incentiveRules', (r) => r.active !== false && (r.appliesTo || []).includes(emp.designation));

// Incentive earned from a list of staffDay rows.
export function incentivesFor(emp, days) {
  return rulesFor(emp).map((rule) => {
    let amount = 0;
    if (rule.type === 'perLitre') amount = days.reduce((a, d) => a + Math.max(0, d.litres - rule.threshold) * rule.rate, 0);
    if (rule.type === 'pctShop') amount = (days.reduce((a, d) => a + d.shopAmount, 0) * rule.rate) / 100;
    if (rule.type === 'targetBonus') amount = days.reduce((a, d) => a + d.total, 0) >= rule.threshold ? rule.rate : 0;
    return { rule, amount: round2(amount) };
  }).filter((x) => x.amount > 0);
}

// Aggregated per employee over a range (leaderboard).
export function leaderboard(from, to) {
  const idx = buildIndex(from, to);
  const dates = dateRange(from, to);
  return db.filter('employees', (e) => e.status !== 'resigned').map((emp) => {
    const days = dates.map((d) => staffDay(emp.id, d, idx));
    const sum = (k) => round2(days.reduce((a, d) => a + d[k], 0));
    const litresByProduct = {};
    days.forEach((d) => Object.entries(d.litresByProduct).forEach(([k, v]) => { litresByProduct[k] = round2((litresByProduct[k] || 0) + v); }));
    const total = sum('total');
    const worked = sum('worked');
    const incentives = incentivesFor(emp, days);
    return {
      employeeId: emp.id, emp, days, litresByProduct, litres: sum('litres'), fuelAmount: sum('fuelAmount'), shopAmount: sum('shopAmount'),
      total, transactions: sum('transactions'), creditSales: sum('creditSales'), variance: sum('variance'), shifts: sum('shifts'), worked,
      perHour: worked ? round2(total / worked) : 0, incentive: round2(incentives.reduce((a, i) => a + i.amount, 0)), incentives,
      shortages: round2(days.reduce((a, d) => a + Math.max(0, -d.variance), 0)),
    };
  }).filter((r) => r.shifts > 0).sort((a, b) => b.total - a.total);
}

export function employeeSeries(employeeId, from, to) {
  const idx = buildIndex(from, to);
  return dateRange(from, to).map((d) => staffDay(employeeId, d, idx));
}
