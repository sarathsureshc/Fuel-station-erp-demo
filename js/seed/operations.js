// Seed 30 days of forecourt operations: dips, deliveries, shifts with meter readings, POS sales, settlements.
import { sid } from './random.js';
import { isOut } from './hr.js';
import { round2, dipToLitres, litresToDip, weightedAvgCost } from '../services/calc.js';
import { addDays, dateRange, weekday, at, today as todayStr, daysBetween } from '../core/time.js';

const SPLIT = { Morning: 0.43, Evening: 0.39, Night: 0.18 };
const BASE = { T1: 4600, T2: 1400, T3: 2900, T4: 3100 };
const DAY_FACTOR = [0.86, 1, 0.98, 1, 1.03, 1.12, 1.06];
const TIMES = { Morning: ['06:00', 0, '14:00', 0], Evening: ['14:00', 0, '22:00', 0], Night: ['22:00', 0, '06:00', 1] };

export function buildOperations(ctx) {
  const { m, people, rosters, ev, rnd, start } = ctx;
  const today = todayStr();
  const now = new Date();
  const S = {
    sales: [], shifts: [], dips: [], fuelReceipts: [], supplierBills: [], stockMoves: [], prices: [...m.prices], audit: [],
    counters: { RC: 0, SH: 0, FR: 0, BILL: 0 }, dailyShop: {},
  };
  const num = (p, w = 4) => `${p}-${String(++S.counters[p]).padStart(w, '0')}`;
  const manager = people.users.find((u) => u.role === 'manager');
  const tankByCode = Object.fromEntries(m.tanks.map((t) => [t.code, t]));
  const truth = { T1: 19500, T2: 8600, T3: 17800, T4: 12600 };
  const product = (id) => m.products.find((p) => p.id === id);
  const fuelOfTank = (t) => product(t.productId);

  addPriceChange(S, m.fuels.u91, 1.62, addDays(start, 12), manager);
  addPriceChange(S, m.fuels.dsl, 1.71, addDays(start, 21), manager);
  const priceOf = (pid, iso) => S.prices.filter((p) => p.productId === pid && p.effectiveFrom <= iso).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0].price;

  dateRange(start, today).forEach((date, dayIdx) => {
    recordDips(S, m, truth, date, rnd, manager);
    m.tanks.forEach((t) => {
      const cap = t.capacity;
      const deliveryAt = at(date, '10:30');
      if (new Date(deliveryAt) > now) return;
      if (t.code === 'T4' && date >= addDays(today, -5)) {
        // Story: T4 is running low today. Late deliveries only top it up enough to land near 20%.
        const drain = BASE.T4 * (daysBetween(date, today) + 0.45);
        if (truth.T4 - drain >= cap * 0.12) return;
        deliver(S, m, t, truth, date, deliveryAt, rnd, fuelOfTank(t), dayIdx, Math.min(cap * 0.9, cap * 0.2 + drain));
        return;
      }
      if (truth[t.code] < cap * 0.42) deliver(S, m, t, truth, date, deliveryAt, rnd, fuelOfTank(t), dayIdx);
    });
    const dayVol = Object.fromEntries(Object.keys(BASE).map((code) => [code, BASE[code] * DAY_FACTOR[weekday(date)] * (1 + dayIdx * 0.003) * rnd.between(0.93, 1.07)]));
    ['Morning', 'Evening', 'Night'].forEach((template) => {
      const [st, so, en, eo] = TIMES[template];
      const openedAt = at(date, st, so);
      if (new Date(openedAt) > now) return;
      const closedAt = at(date, en, eo);
      const closed = new Date(closedAt) <= now;
      const shift = buildShift({ S, m, people, rosters, ev, rnd, date, template, openedAt, closedAt, closed, dayVol, priceOf, tankByCode, today, manager });
      if (shift && closed) Object.entries(shift._litresByTank).forEach(([code, l]) => { truth[code] -= l; });
      if (shift) delete shift._litresByTank;
    });
    // Natural losses / gains overnight (one suspicious day on T2).
    m.tanks.forEach((t) => {
      const sold = S.shifts.filter((s) => s.date === date && s.status !== 'open').reduce((a, s) => a + (s._tank?.[t.code] || 0), 0);
      let lossPct = rnd.between(-0.12, 0.3);
      if (t.code === 'T2' && date === addDays(today, -9)) lossPct = 1.35;
      if (t.code === 'T3' && date === addDays(today, -17)) lossPct = -0.42;
      truth[t.code] -= (sold * lossPct) / 100;
    });
  });
  S.shifts.forEach((s) => { delete s._tank; });
  return S;
}

function addPriceChange(S, prod, price, date, manager) {
  S.prices.push({ id: sid('prc'), createdAt: `${date}T00:00:00.000Z`, updatedAt: `${date}T00:00:00.000Z`, productId: prod.id, price, effectiveFrom: at(date, '06:00'), changedBy: manager.id, note: 'Supplier price revision' });
}

function recordDips(S, m, truth, date, rnd, manager) {
  m.tanks.forEach((t) => {
    const mm = litresToDip(t.calibration, truth[t.code]);
    const litres = dipToLitres(t.calibration, mm);
    truth[t.code] = litres;
    const iso = at(date, '05:55');
    S.dips.push({ id: sid('dip'), createdAt: iso, updatedAt: iso, tankId: t.id, at: iso, date, dipMm: mm, litres, waterMm: rnd.int(0, 6), by: manager.id, note: '' });
  });
}

function deliver(S, m, t, truth, date, iso, rnd, prod, dayIdx, fillTo = t.capacity * 0.9) {
  const supplier = m.suppliers[0];
  const before = truth[t.code] - rnd.int(250, 600);
  const invoiced = Math.floor((fillTo - before) / 1000) * 1000;
  if (invoiced < 4000) return;
  let short = rnd.int(0, 14);
  if (S.fuelReceipts.length === 3) short = 38;
  if (S.fuelReceipts.length === 7) short = 146;
  const salesDuring = rnd.int(30, 90);
  const bMm = litresToDip(t.calibration, before);
  const aMm = litresToDip(t.calibration, before + invoiced - short - salesDuring);
  const bL = dipToLitres(t.calibration, bMm);
  const aL = dipToLitres(t.calibration, aMm);
  const received = round2(aL - bL + salesDuring);
  const cost = round2(prod.cost * rnd.between(0.985, 1.02) * 1000) / 1000;
  prod.cost = weightedAvgCost(truth[t.code], prod.cost, received, cost);
  truth[t.code] += received;
  const number = `FR-${String(++S.counters.FR).padStart(4, '0')}`;
  S.fuelReceipts.push({
    id: sid('frc'), createdAt: iso, updatedAt: iso, number, at: iso, date, tankId: t.id, supplierId: supplier.id,
    invoiceNo: `CPS-${48100 + dayIdx * 3 + S.counters.FR}`, tankerNo: rnd.pick(['TK-4471', 'TK-4502', 'TK-4519']), invoicedLitres: invoiced,
    dipBeforeMm: bMm, dipAfterMm: aMm, beforeLitres: bL, afterLitres: aL, salesDuring, receivedLitres: received, shortage: round2(invoiced - received), costPerLitre: cost, density: round2(rnd.between(0.74, 0.84) * 1000) / 1000,
  });
  S.supplierBills.push({
    id: sid('bil'), createdAt: iso, updatedAt: iso, number: `BILL-${String(++S.counters.BILL).padStart(4, '0')}`, supplierId: supplier.id, date,
    dueDate: addDays(date, supplier.termsDays), amount: round2(invoiced * cost), ref: `${number} · Inv CPS-${48100 + dayIdx * 3 + S.counters.FR}`,
  });
}

function staffFor(rosters, ev, date, template) {
  const on = rosters.filter((r) => r.date === date && r.template === template && !isOut(r.employeeId, date, ev));
  const a = on.find((r) => r.post === 'Nozzles D1–D2')?.employeeId;
  const b = on.find((r) => r.post === 'Nozzles D3–D4')?.employeeId;
  const cashier = on.find((r) => r.post === 'Shop counter')?.employeeId || null;
  return { a: a || b, b: b || a, cashier };
}

function buildShift(c) {
  const { S, m, rosters, ev, rnd, date, template, openedAt, closedAt, closed, dayVol, priceOf, today, manager } = c;
  const staff = staffFor(rosters, ev, date, template);
  if (!staff.a) return null;
  const prices = Object.values(m.fuels).map((p) => ({ productId: p.id, price: priceOf(p.id, openedAt) }));
  const litresByTank = {};
  const readings = m.nozzles.map((n, i) => {
    const t = m.tanks.find((x) => x.id === n.tankId);
    const share = m.nozzles.filter((x) => x.tankId === n.tankId).length;
    const litres = round2((dayVol[t.code] * SPLIT[template] / share) * rnd.between(0.85, 1.15));
    const test = template === 'Morning' && i % 3 === 0 ? 5 : 0;
    const opening = n.totaliser;
    if (closed) {
      n.totaliser = round2(opening + litres + test);
      litresByTank[t.code] = round2((litresByTank[t.code] || 0) + litres);
    }
    return { nozzleId: n.id, attendantId: i < 4 ? staff.a : staff.b, opening, closing: closed ? n.totaliser : null, testLitres: closed ? test : 0, _litres: litres, _price: prices.find((p) => p.productId === t.productId).price };
  });
  const shiftId = sid('shi');
  const number = `SH-${String(++S.counters.SH).padStart(4, '0')}`;
  const salesEnd = closed ? closedAt : new Date().toISOString();
  const sales = [
    ...fuelSales(c, shiftId, readings, openedAt, salesEnd, staff),
    ...shopSales(c, shiftId, openedAt, salesEnd, staff.cashier || staff.a),
  ].sort((x, y) => x.at.localeCompare(y.at));
  sales.forEach((s) => { s.number = `RC-${String(++S.counters.RC).padStart(5, '0')}`; S.sales.push(s); });
  const yesterday = addDays(today, -1);
  const pendingApproval = closed && date === yesterday && template === 'Night';
  const shift = {
    id: shiftId, createdAt: openedAt, updatedAt: closed ? closedAt : openedAt, number, date, template,
    status: !closed ? 'open' : pendingApproval ? 'pending' : 'closed', openedAt, openedBy: manager.id, cashierId: staff.cashier,
    openingFloat: 200, prices, readings: readings.map(({ _litres, _price, ...r }) => r), settlements: [],
    closedAt: closed ? closedAt : null, approvedAt: null, approvedBy: null, _tank: litresByTank, _litresByTank: litresByTank,
  };
  if (closed) settle(c, shift, readings, sales, pendingApproval);
  S.shifts.push(shift);
  return shift;
}

function settle(c, shift, readings, sales, pending) {
  const { rnd, date, today, manager } = c;
  const people = [...new Set([...readings.map((r) => r.attendantId), shift.cashierId].filter(Boolean))];
  const nonCash = (s) => s.payments.filter((p) => p.method !== 'cash').reduce((a, p) => a + p.amount, 0);
  const shopTotal = (s) => s.lines.reduce((a, l) => a + l.qty * l.price, 0);
  const per = people.map((employeeId) => {
    const fuel = readings.filter((r) => r.attendantId === employeeId).reduce((a, r) => a + round2(r._litres * r._price), 0);
    const own = sales.filter((s) => s.attendantId === employeeId);
    const shop = own.filter((s) => s.type === 'shop').reduce((a, s) => a + shopTotal(s), 0);
    const expected = round2(fuel + shop - own.reduce((a, s) => a + nonCash(s), 0));
    const roll = rnd.next();
    let variance = roll < 0.8 ? Math.round(rnd.between(-3, 3) * 2) / 2 : roll < 0.95 ? -rnd.int(8, 35) : rnd.int(5, 20);
    if (date === addDays(today, -7) && shift.template === 'Evening' && employeeId === readings[0].attendantId) variance = -120;
    return { employeeId, counted: round2(expected + variance), expected, variance };
  });
  shift.settlements = per.map(({ employeeId, counted }) => ({ employeeId, counted }));
  if (pending) return;
  const litres = readings.reduce((a, r) => a + r._litres, 0);
  const fuelAmount = readings.reduce((a, r) => a + round2(r._litres * r._price), 0);
  const shopAmount = sales.filter((s) => s.type === 'shop').reduce((a, s) => a + shopTotal(s), 0);
  const nc = { card: 0, mobile: 0, credit: 0, fleet: 0 };
  sales.forEach((s) => s.payments.forEach((p) => { if (p.method !== 'cash') nc[p.method] = round2(nc[p.method] + p.amount); }));
  const expectedCash = round2(per.reduce((a, p) => a + p.expected, 0));
  const countedCash = round2(per.reduce((a, p) => a + p.counted, 0));
  shift.status = 'closed';
  shift.approvedAt = new Date(new Date(shift.closedAt).getTime() + 40 * 60000).toISOString();
  shift.approvedBy = manager.id;
  shift.snapshot = {
    litres: round2(litres), fuelAmount: round2(fuelAmount), shopAmount: round2(shopAmount), total: round2(fuelAmount + shopAmount), nonCash: nc,
    expectedCash, countedCash, variance: round2(countedCash - expectedCash), perEmployee: per.map(({ employeeId, expected, counted, variance }) => ({ employeeId, expected, counted, variance: round2(variance) })),
  };
}

const spreadTime = (rnd, from, to) => new Date(new Date(from).getTime() + rnd.next() * (new Date(to) - new Date(from))).toISOString();

function fuelSales(c, shiftId, readings, from, to, staff) {
  const { m, rnd } = c;
  const out = [];
  [staff.a, staff.b].filter((v, i, arr) => v && arr.indexOf(v) === i).forEach((emp) => {
    const mine = readings.filter((r) => r.attendantId === emp);
    const budget = mine.reduce((a, r) => a + r._litres * r._price, 0) * 0.6;
    let used = 0;
    const count = rnd.int(7, 12);
    for (let k = 0; k < count && used < budget; k++) {
      const method = rnd.weighted([{ v: 'card', w: 48 }, { v: 'mobile', w: 30 }, { v: 'credit', w: 22 }]).v;
      let nozzle = rnd.pick(mine);
      let customer = null;
      let vehicle = null;
      let litres = round2(rnd.between(14, 58));
      if (method === 'credit') {
        customer = rnd.weighted(m.customers.map((cu) => ({ v: cu, w: cu.weight }))).v;
        vehicle = rnd.pick(m.vehicles.filter((v) => v.customerId === customer.id));
        const tankIds = m.tanks.filter((t) => t.productId === vehicle.productId).map((t) => t.id);
        nozzle = mine.find((r) => tankIds.includes(m.nozzles.find((n) => n.id === r.nozzleId).tankId));
        if (!nozzle) continue;
        litres = round2(customer.type === 'individual' ? rnd.between(25, 45) : rnd.between(55, 190));
      }
      const amount = round2(litres * nozzle._price);
      used += amount;
      const t = m.tanks.find((x) => x.id === m.nozzles.find((n) => n.id === nozzle.nozzleId).tankId);
      const prod = m.products.find((p) => p.id === t.productId);
      const iso = spreadTime(rnd, from, to);
      out.push(compact({
        id: sid('sal'), createdAt: iso, at: iso, shiftId, attendantId: emp, type: 'fuel',
        lines: [{ productId: prod.id, nozzleId: nozzle.nozzleId, qty: litres, price: nozzle._price, discount: 0, taxRate: prod.taxRate, cost: prod.cost }],
        payments: [{ method: customer?.type === 'fleet' ? 'fleet' : method, amount }],
        customerId: customer?.id, vehicleId: vehicle?.id, odometer: customer ? rnd.int(20000, 240000) : null, status: 'done',
      }));
    }
  });
  return out;
}

function shopSales(c, shiftId, from, to, seller) {
  const { m, rnd, S } = c;
  const shop = m.products.filter((p) => p.kind !== 'fuel');
  const weights = shop.map((p) => ({ v: p, w: p.category === 'Beverages' || p.category === 'Snacks' ? 6 : p.kind === 'lube' ? 1.4 : 1.2 }));
  const out = [];
  const count = rnd.int(6, 11);
  for (let k = 0; k < count; k++) {
    const lines = [];
    const n = rnd.int(1, 3);
    for (let j = 0; j < n; j++) {
      const p = rnd.weighted(weights).v;
      const qty = p.kind === 'lube' ? 1 : rnd.int(1, 2);
      if (lines.some((l) => l.productId === p.id)) continue;
      lines.push({ productId: p.id, qty, price: p.price, discount: 0, taxRate: p.taxRate, cost: p.cost });
      const day = c.date;
      S.dailyShop[`${day}|${p.id}`] = (S.dailyShop[`${day}|${p.id}`] || 0) + qty;
    }
    if (!lines.length) continue;
    const total = round2(lines.reduce((a, l) => a + l.qty * l.price, 0));
    const method = rnd.weighted([{ v: 'cash', w: 55 }, { v: 'card', w: 35 }, { v: 'mobile', w: 10 }]).v;
    const iso = spreadTime(rnd, from, to);
    out.push(compact({ id: sid('sal'), createdAt: iso, at: iso, shiftId, attendantId: seller, type: 'shop', lines, payments: [{ method, amount: total }], status: 'done' }));
  }
  return out;
}

function compact(obj) {
  Object.keys(obj).forEach((k) => (obj[k] === null || obj[k] === undefined) && delete obj[k]);
  return obj;
}

export const daysSince = (a, b) => daysBetween(a, b);
