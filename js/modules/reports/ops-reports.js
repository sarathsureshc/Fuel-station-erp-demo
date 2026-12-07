// Operations report definitions consumed by the Reports page (OPS_REPORTS).
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, litres, dec, pct, date as fmtDate, dateTime, int } from '../../core/format.js';
import { dateRange, dateOf } from '../../core/time.js';
import { fuelChip, fuelColor } from '../../components/ui.js';
import { sum } from '../../components/table.js';
import { barChart, donutChart } from '../../components/chart.js';
import { round2 } from '../../services/calc.js';
import { fuels, productName, supplierName, userName, productById } from '../../services/station.js';
import { reconciliation } from '../../services/tank.js';
import { shiftTotals } from '../../services/shift.js';
import { dayFigures, dayFuel, salesByDate } from '../../services/ops-stats.js';
import { saleTotal, methodLabel } from '../../services/sales.js';

const L = (key, label) => ({ key, label, align: 'right', render: (r) => (r[key] === null ? '—' : litres(r[key])), total: (rows) => litres(sum(rows, (r) => r[key])), csv: (r) => r[key] });
const M = (key, label) => ({ key, label, align: 'right', render: (r) => money(r[key]), total: (rows) => money(sum(rows, (r) => r[key])), csv: (r) => r[key] });
const days = (p) => dateRange(p.from, p.to);
const tanksOf = (pid) => db.filter('tanks', (t) => t.productId === pid && t.active !== false);

function dsr({ date }) {
  const fuel = dayFuel(date);
  const rows = fuels().map((p) => {
    const rec = tanksOf(p.id).map((t) => reconciliation(t.id, date));
    const s = (k) => (rec.some((r) => r[k] === null) ? null : round2(sum(rec, (r) => r[k])));
    return { productId: p.id, opening: s('opening'), receipts: s('receipts'), sales: s('sales'), book: s('book'), closing: s('closing'), variance: s('variance'), amount: fuel.byProduct[p.id]?.amount || 0 };
  });
  const f = dayFigures(date);
  return {
    columns: [{ key: 'productId', label: 'Fuel', render: (r) => fuelChip(productById(r.productId)), csv: (r) => productName(r.productId) }, L('opening', 'Opening'), L('receipts', 'Receipts'), L('sales', 'Meter sales'), L('book', 'Book'), L('closing', 'Closing dip'), L('variance', 'Variance'),
      { key: 'pct', label: 'Var %', align: 'right', render: (r) => (r.variance === null || !r.sales ? '—' : pct((r.variance / r.sales) * 100, 2)), csv: (r) => (r.sales ? round2((r.variance / r.sales) * 100) : '') }, M('amount', 'Fuel sales')],
    rows,
    summary: [{ label: 'Total sales', value: money(f.total) }, { label: 'Fuel', value: money(f.fuel.amount) }, { label: 'Shop', value: money(f.shopAmount) }, { label: 'Cash', value: money(f.cash) }, { label: 'Card + mobile', value: money(f.nonCash.card + f.nonCash.mobile) }, { label: 'Credit & fleet', value: money(f.credit) }],
  };
}

function shiftReport(p) {
  const rows = db.filter('shifts', (s) => s.status !== 'open' && s.date >= p.from && s.date <= p.to).sort((a, b) => a.openedAt.localeCompare(b.openedAt)).map((s) => {
    const t = s.snapshot || shiftTotals(s);
    return { number: s.number, date: s.date, template: s.template, status: s.status, litres: t.litres, fuelAmount: t.fuelAmount, shopAmount: t.shopAmount, nonCash: t.nonCashTotal ?? sum(Object.values(t.nonCash), (v) => v), expectedCash: t.expectedCash, countedCash: t.countedCash, variance: t.variance };
  });
  return {
    columns: [{ key: 'number', label: 'Shift' }, { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'template', label: 'Template' }, L('litres', 'Litres'), M('fuelAmount', 'Fuel'), M('shopAmount', 'Shop'), M('nonCash', 'Non-cash'), M('expectedCash', 'Expected cash'), M('countedCash', 'Counted'),
      { key: 'variance', label: 'Variance', align: 'right', render: (r) => h('span', { class: r.variance < 0 ? 'neg' : '' }, money(r.variance)), total: (x) => money(sum(x, (r) => r.variance)), csv: (r) => r.variance }],
    rows,
    summary: [{ label: 'Shifts', value: int(rows.length) }, { label: 'Litres', value: litres(sum(rows, (r) => r.litres)) }, { label: 'Net cash variance', value: money(sum(rows, (r) => r.variance)) }, { label: 'Shifts short', value: int(rows.filter((r) => r.variance < -1).length) }],
  };
}

function byProduct(p) {
  const acc = {};
  const add = (pid, qty, amount, cost) => { const o = (acc[pid] ||= { productId: pid, qty: 0, amount: 0, cost: 0 }); o.qty += qty; o.amount += amount; o.cost += cost; };
  days(p).forEach((d) => {
    Object.entries(dayFuel(d).byProduct).forEach(([pid, v]) => add(pid, v.litres, v.amount, v.litres * (db.get('products', pid)?.cost || 0)));
    salesByDate(d).filter((s) => s.type === 'shop').forEach((s) => s.lines.forEach((l) => add(l.productId, l.qty, l.qty * l.price - (l.discount || 0), l.qty * (l.cost || 0))));
  });
  const rows = Object.values(acc).map((r) => ({ ...r, qty: round2(r.qty), amount: round2(r.amount), margin: round2(r.amount - r.cost), kind: db.get('products', r.productId)?.kind }));
  const top = rows.filter((r) => r.kind === 'fuel');
  return {
    columns: [{ key: 'productId', label: 'Product', render: (r) => (r.kind === 'fuel' ? fuelChip(productById(r.productId)) : productName(r.productId)), csv: (r) => productName(r.productId) },
      { key: 'qty', label: 'Quantity', align: 'right', render: (r) => (r.kind === 'fuel' ? litres(r.qty) : dec(r.qty)), csv: (r) => r.qty }, M('amount', 'Sales'), M('margin', 'Gross margin'),
      { key: 'mpct', label: 'Margin %', align: 'right', sort: (r) => r.margin / (r.amount || 1), render: (r) => pct((r.margin / (r.amount || 1)) * 100), csv: (r) => round2((r.margin / (r.amount || 1)) * 100) }],
    rows, summary: [{ label: 'Sales', value: money(sum(rows, (r) => r.amount)) }, { label: 'Gross margin', value: money(sum(rows, (r) => r.margin)) }, { label: 'Fuel litres', value: litres(sum(top, (r) => r.qty)) }],
    chart: donutChart({ items: top.map((r) => ({ label: productName(r.productId), value: r.amount, color: fuelColor(db.get('products', r.productId)) })), fmt: (v) => money(v, { compact: true }) }),
  };
}

function byPayment(p) {
  const figs = days(p).map(dayFigures);
  const tot = (fn) => round2(sum(figs, fn));
  const rows = [
    { method: 'cash', amount: tot((f) => f.cash) }, { method: 'card', amount: tot((f) => f.nonCash.card) }, { method: 'mobile', amount: tot((f) => f.nonCash.mobile) },
    { method: 'fleet', amount: tot((f) => f.nonCash.fleet) }, { method: 'credit', amount: tot((f) => f.nonCash.credit) },
  ];
  const total = sum(rows, (r) => r.amount);
  const colors = { cash: 'var(--success)', card: 'var(--primary)', mobile: 'var(--series-3)', fleet: 'var(--accent)', credit: 'var(--series-5)' };
  return {
    columns: [{ key: 'method', label: 'Payment method', render: (r) => methodLabel(r.method), csv: (r) => r.method }, M('amount', 'Amount'), { key: 'share', label: 'Share', align: 'right', sort: (r) => r.amount, render: (r) => pct((r.amount / (total || 1)) * 100), csv: (r) => round2((r.amount / (total || 1)) * 100) }],
    rows, summary: [{ label: 'Total collected', value: money(total) }],
    chart: donutChart({ items: rows.map((r) => ({ label: methodLabel(r.method), value: r.amount, color: colors[r.method] })), fmt: (v) => money(v, { compact: true }) }),
  };
}

function byHour(p) {
  const rows = Array.from({ length: 24 }, (_, hr) => ({ hour: hr, count: 0, amount: 0 }));
  days(p).forEach((d) => salesByDate(d).forEach((s) => { const r = rows[new Date(s.at).getHours()]; r.count += 1; r.amount = round2(r.amount + saleTotal(s)); }));
  return {
    columns: [{ key: 'hour', label: 'Hour', render: (r) => `${String(r.hour).padStart(2, '0')}:00 – ${String(r.hour).padStart(2, '0')}:59` },
      { key: 'count', label: 'Receipts', align: 'right', total: (x) => int(sum(x, (r) => r.count)) }, M('amount', 'POS value'), { key: 'avg', label: 'Avg ticket', align: 'right', sort: (r) => r.amount / (r.count || 1), render: (r) => money(r.count ? r.amount / r.count : 0), csv: (r) => (r.count ? round2(r.amount / r.count) : 0) }],
    rows, summary: [{ label: 'Busiest hour', value: `${String(rows.reduce((a, b) => (b.amount > a.amount ? b : a)).hour).padStart(2, '0')}:00` }, { label: 'Receipts', value: int(sum(rows, (r) => r.count)) }],
    chart: barChart({ labels: rows.map((r) => `${r.hour}h`), series: [{ name: 'POS value', color: 'var(--primary)', values: rows.map((r) => r.amount) }], fmt: (v) => money(v, { compact: true }) }),
  };
}

function tankRecon(p) {
  const tol = db.settings().varianceTolerancePct ?? 0.5;
  const rows = days(p).flatMap((d) => db.filter('tanks', (t) => t.active !== false).map((t) => ({ ...reconciliation(t.id, d), code: t.code, productId: t.productId })));
  return {
    columns: [{ key: 'date', label: 'Date', render: (r) => fmtDate(r.date) }, { key: 'code', label: 'Tank' }, { key: 'productId', label: 'Fuel', render: (r) => fuelChip(productById(r.productId)), csv: (r) => productName(r.productId) },
      L('opening', 'Opening'), L('receipts', 'Receipts'), L('sales', 'Sales'), L('book', 'Book'), L('closing', 'Dip'), L('variance', 'Variance'),
      { key: 'pct', label: 'Var %', align: 'right', render: (r) => (r.pct === null ? '—' : h('span', { class: Math.abs(r.pct) > tol ? 'neg strong' : '' }, pct(r.pct, 2))), csv: (r) => r.pct }],
    rows, summary: [{ label: 'Net variance', value: litres(sum(rows, (r) => r.variance || 0)) }, { label: 'Days out of tolerance', value: int(rows.filter((r) => r.status === 'out').length) }, { label: 'Tolerance', value: `±${tol}%` }],
  };
}

function receipts(p) {
  const rows = db.filter('fuelReceipts', (r) => r.date >= p.from && r.date <= p.to).sort((a, b) => a.at.localeCompare(b.at)).map((r) => ({ ...r, value: round2(r.invoicedLitres * r.costPerLitre), code: db.get('tanks', r.tankId)?.code }));
  return {
    columns: [{ key: 'number', label: 'Receipt' }, { key: 'at', label: 'Time', render: (r) => dateTime(r.at) }, { key: 'code', label: 'Tank' }, { key: 'supplierId', label: 'Supplier', render: (r) => supplierName(r.supplierId), csv: (r) => supplierName(r.supplierId) },
      { key: 'invoiceNo', label: 'Invoice' }, L('invoicedLitres', 'Invoiced'), L('receivedLitres', 'Received'), L('shortage', 'Shortage'), M('value', 'Value')],
    rows, summary: [{ label: 'Deliveries', value: int(rows.length) }, { label: 'Litres received', value: litres(sum(rows, (r) => r.receivedLitres)) }, { label: 'Total shortage', value: litres(sum(rows, (r) => r.shortage)) }, { label: 'Value', value: money(sum(rows, (r) => r.value)) }],
  };
}

function priceHistory(p) {
  const all = db.all('prices').slice().sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const rows = all.filter((x) => dateOf(x.effectiveFrom) >= p.from && dateOf(x.effectiveFrom) <= p.to)
    .map((x) => ({ ...x, old: all.filter((y) => y.productId === x.productId && y.effectiveFrom < x.effectiveFrom).at(-1)?.price ?? null }));
  return {
    columns: [{ key: 'effectiveFrom', label: 'Effective', render: (r) => dateTime(r.effectiveFrom) }, { key: 'productId', label: 'Fuel', render: (r) => fuelChip(productById(r.productId)), csv: (r) => productName(r.productId) },
      { key: 'old', label: 'Old price', align: 'right', render: (r) => (r.old === null ? '—' : money(r.old)) }, { key: 'price', label: 'New price', align: 'right', render: (r) => money(r.price) },
      { key: 'changedBy', label: 'Changed by', render: (r) => userName(r.changedBy), csv: (r) => userName(r.changedBy) }, { key: 'note', label: 'Note' }],
    rows, summary: [{ label: 'Price changes', value: int(rows.length) }],
  };
}

export const OPS_REPORTS = [
  { key: 'dsr', group: 'Operations', title: 'Daily sales report (DSR)', description: 'Per fuel: opening dip, receipts, meter sales, book vs physical closing and amounts.', params: ['date'], build: dsr },
  { key: 'shift-report', group: 'Operations', title: 'Shift report', description: 'Litres, sales and cash settlement for every closed shift.', params: ['dateRange'], build: shiftReport },
  { key: 'sales-product', group: 'Operations', title: 'Sales by product', description: 'Fuel (meter) and shop sales with gross margin.', params: ['dateRange'], build: byProduct },
  { key: 'sales-payment', group: 'Operations', title: 'Sales by payment method', description: 'Cash, card, mobile, fleet and credit collections.', params: ['dateRange'], build: byPayment },
  { key: 'sales-hour', group: 'Operations', title: 'Sales by hour', description: 'POS receipts and value by hour of day.', params: ['dateRange'], build: byHour },
  { key: 'tank-recon', group: 'Operations', title: 'Tank reconciliation', description: 'Daily book vs physical stock per tank with variance flags.', params: ['dateRange'], build: tankRecon },
  { key: 'fuel-receipts', group: 'Operations', title: 'Fuel deliveries', description: 'Tanker receipts, received volume and shortages.', params: ['dateRange'], build: receipts },
  { key: 'price-history', group: 'Operations', title: 'Price change history', description: 'Pump price revisions over the period.', params: ['dateRange'], build: priceHistory },
];
