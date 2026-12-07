// Seed receivables, payables, shop purchasing, expenses, bank movements and closed days.
import { sid } from './random.js';
import { round2 } from '../services/calc.js';
import { addDays, dateRange, dateOf, at, today as todayStr } from '../core/time.js';

const stamp = (date, hh = '10:00') => at(date, hh);
const row = (prefix, date, data) => ({ id: sid(prefix), createdAt: stamp(date), updatedAt: stamp(date), ...data });

export function buildFinance({ m, people, ops, start, rnd }) {
  const today = todayStr();
  const F = { invoices: [], customerPayments: [], supplierPayments: [], purchaseOrders: [], expenses: [], bankTxns: [], dayCloses: [], counters: { INV: 0, PO: 0, BILL: ops.counters.BILL } };
  const credit = (s) => s.payments.filter((p) => ['credit', 'fleet'].includes(p.method)).reduce((a, p) => a + p.amount, 0);
  const bank = people.bankAccounts[0];

  // Fortnightly invoice for the first 15 days of credit sales.
  const invDate = addDays(start, 15);
  m.customers.forEach((c) => {
    const sales = ops.sales.filter((s) => s.customerId === c.id && dateOf(s.at) < invDate);
    if (!sales.length) return;
    const amount = round2(sales.reduce((a, s) => a + credit(s), 0));
    const inv = row('inv', invDate, {
      number: `INV-${String(++F.counters.INV).padStart(4, '0')}`, customerId: c.id, date: invDate, dueDate: addDays(invDate, c.termsDays),
      periodFrom: dateOf(sales[0].at), periodTo: addDays(invDate, -1), saleIds: sales.map((s) => s.id), amount, tax: round2(amount * 10 / 110),
    });
    sales.forEach((s) => { s.invoiceId = inv.id; });
    F.invoices.push(inv);
    const plan = { 'Swift Logistics': [1, 7, 'bank'], 'Blue Ocean Couriers': [1, 10, 'cheque'], 'Metro Construction': [0.5, 12, 'bank'], 'GreenLeaf Farms': [1, 5, 'bank'], 'Dr. Hannah Wright': [1, 3, 'card'] }[c.name];
    if (plan && addDays(invDate, plan[1]) < today) {
      F.customerPayments.push(row('cpm', addDays(invDate, plan[1]), { customerId: c.id, date: addDays(invDate, plan[1]), amount: round2(amount * plan[0] + (plan[0] === 1 ? c.openingBalance : 0)), method: plan[2], ref: plan[2] === 'cheque' ? 'CHQ 004512' : `TRF-${rnd.int(10000, 99999)}` }));
    }
  });
  const cabs = m.customers.find((c) => c.name === 'City Cabs Co.');
  F.customerPayments.push(row('cpm', addDays(start, 4), { customerId: cabs.id, date: addDays(start, 4), amount: 15000, method: 'cash', ref: 'Part payment' }));

  // Supplier payments for fuel bills older than 6 days; lubricant opening balance part-paid.
  ops.supplierBills.forEach((b) => {
    const payDate = addDays(b.date, 6);
    if (payDate < today) F.supplierPayments.push(row('spm', payDate, { supplierId: b.supplierId, date: payDate, amount: b.amount, method: 'bank', ref: `TRF-${rnd.int(100000, 999999)}` }));
  });
  F.supplierPayments.push(row('spm', addDays(start, 9), { supplierId: m.suppliers[1].id, date: addDays(start, 9), amount: 14000, method: 'bank', ref: 'On account' }));

  buildPurchases(F, m, ops, start, today);
  buildExpenses(F, people, start, today, rnd);
  buildBank(F, ops, bank, start, today);
  buildDailyShopMoves(ops, m);
  openingStock(ops, m, start, rnd);

  dateRange(start, addDays(today, -2)).forEach((date) => {
    const shifts = ops.shifts.filter((s) => s.date === date && s.snapshot);
    F.dayCloses.push(row('dcl', addDays(date, 1), {
      date, closedAt: stamp(addDays(date, 1), '07:15'), closedBy: people.users[1].id,
      snapshot: { litres: round2(shifts.reduce((a, s) => a + s.snapshot.litres, 0)), sales: round2(shifts.reduce((a, s) => a + s.snapshot.total, 0)), cash: round2(shifts.reduce((a, s) => a + s.snapshot.countedCash, 0)) },
    }));
  });
  return F;
}

function buildPurchases(F, m, ops, start, today) {
  const [, lube, mart] = m.suppliers;
  const shop = m.products.filter((p) => p.kind !== 'fuel');
  const plan = [[3, mart, 'shop'], [8, lube, 'lube'], [10, mart, 'shop'], [17, mart, 'shop'], [22, lube, 'lube'], [24, mart, 'shop'], [29, mart, 'shop']];
  const sold = {};
  Object.entries(ops.dailyShop).forEach(([key, q]) => { const id = key.split('|')[1]; sold[id] = (sold[id] || 0) + q; });
  const orderQty = (p, days) => Math.max(6, Math.ceil(((sold[p.id] || 0) / 30) * days / 6) * 6);
  plan.forEach(([d, supplier, kind]) => {
    const date = addDays(start, d);
    if (date > today) return;
    const last = date >= addDays(today, -1);
    const lines = shop.filter((p) => (kind === 'lube' ? p.kind === 'lube' : p.kind === 'shop') && p.code !== 'CC-BRAKE')
      .map((p) => ({ productId: p.id, qty: orderQty(p, kind === 'lube' ? 14 : 6), cost: p.cost }))
      .map((l) => ({ ...l, receivedQty: last ? 0 : l.qty }));
    const po = row('pur', date, { number: `PO-${String(++F.counters.PO).padStart(4, '0')}`, date, supplierId: supplier.id, status: last ? 'sent' : 'received', lines, expectedDate: addDays(date, 2) });
    F.purchaseOrders.push(po);
    if (last) return;
    const recvDate = addDays(date, 1);
    lines.forEach((l) => {
      const p = shop.find((x) => x.id === l.productId);
      ops.stockMoves.push(row('stm', recvDate, { productId: p.id, date: stamp(recvDate, '11:00'), type: 'purchase', qty: l.qty, cost: l.cost, refId: po.id, note: po.number }));
    });
    const amount = round2(lines.reduce((a, l) => a + l.qty * l.cost, 0));
    ops.supplierBills.push(row('bil', recvDate, { number: `BILL-${String(++F.counters.BILL).padStart(4, '0')}`, supplierId: supplier.id, date: recvDate, dueDate: addDays(recvDate, supplier.termsDays), amount, ref: po.number }));
    if (supplier === mart && addDays(recvDate, 12) < today) F.supplierPayments.push(row('spm', addDays(recvDate, 12), { supplierId: supplier.id, date: addDays(recvDate, 12), amount, method: 'bank', ref: po.number }));
  });
  const coolant = shop.find((p) => p.code === 'CC-COOL');
  ops.stockMoves.push(row('stm', addDays(today, -4), { productId: coolant.id, date: stamp(addDays(today, -4), '18:00'), type: 'damage', qty: -2, cost: coolant.cost, refId: '', note: 'Leaking bottles' }));
}

// Opening stock move so the ledger reconciles to a believable closing stock per product.
function openingStock(ops, m, start, rnd) {
  m.products.filter((p) => p.kind !== 'fuel').forEach((p) => {
    const moved = ops.stockMoves.filter((s) => s.productId === p.id).reduce((a, s) => a + s.qty, 0);
    let target = p.code === 'CC-BRAKE' ? 4 : p.code === 'SN-SANDW' ? 12 : Math.round(p.reorderLevel * rnd.between(1.3, 2.6));
    let opening = target - moved;
    if (opening < p.reorderLevel) { opening = p.reorderLevel; target = opening + moved; }
    p.stockQty = target;
    ops.stockMoves.push(row('stm', start, { productId: p.id, date: stamp(start, '00:00'), type: 'adjust', qty: opening, cost: p.cost, refId: '', note: 'Opening stock' }));
  });
}

function buildExpenses(F, people, start, today, rnd) {
  const cat = Object.fromEntries(people.expenseCategories.map((c) => [c.name, c.id]));
  const add = (date, name, amount, paidFrom, note) => date <= today && F.expenses.push(row('exp', date, { date, categoryId: cat[name], amount, paidFrom, note }));
  dateRange(start, today).forEach((date) => {
    if (date.endsWith('-01')) {
      add(date, 'Rent', 85000, 'bank', 'Monthly site lease');
      add(date, 'Security', 30000, 'bank', 'Guard services');
      add(date, 'Internet & Phone', 2500, 'bank', 'Fibre + mobile plan');
    }
    if (date.endsWith('-05')) add(date, 'Electricity', round2(rnd.between(38000, 46000)), 'bank', 'Utility bill');
    if (date.endsWith('-28')) add(date, 'Bank charges', 590, 'bank', 'Account fees');
  });
  dateRange(start, today).filter((_, i) => i % 7 === 2).forEach((date) => add(date, 'Cleaning', 1500, 'cash', 'Forecourt deep clean'));
  add(addDays(start, 9), 'Maintenance', 4800, 'cash', 'Nozzle hose replacement D3');
  add(addDays(start, 19), 'Maintenance', 12500, 'bank', 'Generator service');
  add(addDays(start, 13), 'Miscellaneous', 850, 'cash', 'Office supplies');
  add(addDays(start, 26), 'Miscellaneous', 600, 'cash', 'Drinking water');
  add(addDays(today, -1), 'Maintenance', 2200, 'cash', 'Canopy light replacement');
}

function buildBank(F, ops, bank, start, today) {
  dateRange(addDays(start, 1), today).forEach((date) => {
    const prev = addDays(date, -1);
    const shifts = ops.shifts.filter((s) => s.date === prev && s.settlements.length);
    const cash = shifts.reduce((a, s) => a + s.settlements.reduce((x, st) => x + st.counted, 0), 0);
    if (cash > 0) F.bankTxns.push(row('btx', date, { bankAccountId: bank.id, date, type: 'deposit', amount: Math.floor((cash - 10000) / 1000) * 1000, ref: `Cash deposit for ${prev}` }));
    const cards = ops.sales.filter((s) => dateOf(s.at) === prev).reduce((a, s) => a + s.payments.filter((p) => p.method === 'card' || p.method === 'mobile').reduce((x, p) => x + p.amount, 0), 0);
    if (cards > 0) {
      F.bankTxns.push(row('btx', date, { bankAccountId: bank.id, date, type: 'settlement', amount: round2(cards * 0.985), ref: `Card & mobile settlement ${prev}` }));
      F.bankTxns.push(row('btx', date, { bankAccountId: bank.id, date, type: 'charge', amount: round2(cards * 0.015), ref: `Merchant fees ${prev}` }));
    }
  });
}

function buildDailyShopMoves(ops, m) {
  Object.entries(ops.dailyShop).forEach(([key, qty]) => {
    const [date, productId] = key.split('|');
    const p = m.products.find((x) => x.id === productId);
    ops.stockMoves.push(row('stm', date, { productId, date: stamp(date, '23:00'), type: 'sale', qty: -qty, cost: p.cost, refId: '', note: 'POS sales (daily total)' }));
  });
}
