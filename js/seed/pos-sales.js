// Seed: card, mobile, credit and shop POS receipts generated inside each demo shift.
import { sid } from './random.js';
import { round2 } from '../services/calc.js';

const spreadTime = (rnd, from, to) => new Date(new Date(from).getTime() + rnd.next() * (new Date(to) - new Date(from))).toISOString();

export function fuelSales(c, shiftId, readings, from, to, staff) {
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

export function shopSales(c, shiftId, from, to, seller) {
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
