// Finance & commercial report definitions for the reports shell.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, date, dateTime, int, pct } from '../../core/format.js';
import { badge, statusBadge } from '../../components/ui.js';
import { sum } from '../../components/table.js';
import { donutChart, barChart } from '../../components/chart.js';
import { round2, sumBy, groupBy, AGE_BUCKETS } from '../../services/calc.js';
import { ageing, outstanding, ledger } from '../../services/credit.js';
import { supplierOutstanding, billsOf, paymentsOf } from '../../services/purchase.js';
import { cashBook, profitLoss } from '../../services/cashbook.js';
import { productName, userName } from '../../services/station.js';
import { dateOf } from '../../core/time.js';

const COLORS = ['var(--primary)', 'var(--accent)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--fuel-unleaded)', 'var(--fuel-premium)', 'var(--text-muted)'];
const m = (key, label, opts = {}) => ({ key, label, align: 'right', render: (r) => money(r[key]), csv: (r) => r[key], total: opts.total === false ? null : (all) => money(sum(all, (r) => r[key])), ...opts });
const inRange = (d, p) => d >= p.from && d <= p.to;

const stock = {
  key: 'stock', group: 'Inventory', title: 'Stock valuation', description: 'Shop and lubricant stock on hand at weighted average cost.', params: [],
  build() {
    const rows = db.filter('products', (p) => p.kind !== 'fuel').map((p) => ({ ...p, value: round2(p.stockQty * p.cost), retail: round2(p.stockQty * p.price), low: p.stockQty <= p.reorderLevel }));
    return {
      summary: [{ label: 'Stock value', value: money(sum(rows, (r) => r.value)) }, { label: 'Retail value', value: money(sum(rows, (r) => r.retail)) }, { label: 'Below reorder', value: String(rows.filter((r) => r.low).length) }],
      columns: [
        { key: 'name', label: 'Product' }, { key: 'category', label: 'Category' },
        { key: 'stockQty', label: 'Qty', align: 'right', render: (r) => int(r.stockQty) }, { key: 'reorderLevel', label: 'Reorder', align: 'right' },
        m('cost', 'Cost', { total: false }), m('value', 'Value'), m('retail', 'Retail value'),
        { key: 'low', label: 'Status', render: (r) => (r.low ? badge('Reorder', 'danger') : badge('OK', 'success')), csv: (r) => (r.low ? 'Reorder' : 'OK') },
      ],
      rows,
    };
  },
};

const stockMoves = {
  key: 'stock-moves', group: 'Inventory', title: 'Stock movements', description: 'Every stock in and out for the period.', params: ['dateRange'],
  build(p) {
    const rows = db.filter('stockMoves', (s) => inRange(dateOf(s.date), p)).map((s) => ({ ...s, product: productName(s.productId), value: round2(s.qty * (s.cost || 0)) }));
    const by = (t) => sumBy(rows.filter((r) => r.type === t), (r) => r.qty);
    return {
      summary: [{ label: 'Purchased qty', value: int(by('purchase')) }, { label: 'Sold qty', value: int(-by('sale')) }, { label: 'Damaged / adjusted', value: int(by('damage') + by('adjust')) }],
      columns: [{ key: 'date', label: 'Date', render: (r) => dateTime(r.date) }, { key: 'product', label: 'Product' }, { key: 'type', label: 'Type' }, { key: 'note', label: 'Reference' }, { key: 'qty', label: 'Qty', align: 'right', total: (all) => int(sum(all, (r) => r.qty)) }, m('value', 'Value')],
      rows,
    };
  },
};

const customerAgeing = {
  key: 'customer-ageing', group: 'Receivables', title: 'Customer ageing', description: 'Outstanding credit by age bucket (FIFO).', params: [],
  build() {
    const rows = db.all('customers').map((c) => ({ name: c.name, limit: c.creditLimit, total: outstanding(c.id), ...ageing(c.id) }));
    const totals = AGE_BUCKETS.map((b) => sum(rows, (r) => r[b]));
    return {
      summary: [{ label: 'Total receivable', value: money(sum(rows, (r) => r.total)) }, { label: 'Over 30 days', value: money(totals[1] + totals[2] + totals[3]) }],
      chart: barChart({ labels: AGE_BUCKETS.map((b) => `${b} days`), series: [{ name: 'Outstanding', color: 'var(--primary)', values: totals }], stacked: false, fmt: (v) => money(v, { compact: true }), height: 180 }),
      columns: [{ key: 'name', label: 'Customer' }, m('limit', 'Limit', { total: false }), ...AGE_BUCKETS.map((b) => m(b, `${b} d`)), m('total', 'Total')],
      rows,
    };
  },
};

const customerStatement = {
  key: 'customer-statement', group: 'Receivables', title: 'Customer statement summary', description: 'Opening, credit sales, payments and closing balance per customer.', params: ['dateRange'],
  build(p) {
    const rows = db.all('customers').map((c) => {
      const l = ledger(c.id);
      const before = l.filter((r, i) => i === 0 || dateOf(r.date) < p.from).at(-1);
      const inside = l.slice(1).filter((r) => inRange(dateOf(r.date), p));
      const opening = before?.balance ?? 0;
      const charges = sumBy(inside, (r) => r.debit);
      const paid = sumBy(inside, (r) => r.credit);
      return { name: c.name, opening, charges, paid, closing: round2(opening + charges - paid) };
    });
    return { summary: [{ label: 'Credit sales', value: money(sum(rows, (r) => r.charges)) }, { label: 'Collected', value: money(sum(rows, (r) => r.paid)) }], columns: [{ key: 'name', label: 'Customer' }, m('opening', 'Opening'), m('charges', 'Credit sales'), m('paid', 'Payments'), m('closing', 'Closing')], rows };
  },
};

const supplierOut = {
  key: 'supplier-outstanding', group: 'Payables', title: 'Supplier outstanding', description: 'What the station owes each supplier.', params: [],
  build() {
    const rows = db.all('suppliers').map((s) => ({ name: s.name, opening: s.openingBalance || 0, billed: sumBy(billsOf(s.id), (b) => b.amount), paid: sumBy(paymentsOf(s.id), (x) => x.amount), outstanding: supplierOutstanding(s.id), terms: `${s.termsDays} days` }));
    return { summary: [{ label: 'Total payable', value: money(sum(rows, (r) => r.outstanding)) }, { label: 'Billed', value: money(sum(rows, (r) => r.billed)) }], columns: [{ key: 'name', label: 'Supplier' }, { key: 'terms', label: 'Terms' }, m('opening', 'Opening'), m('billed', 'Billed'), m('paid', 'Paid'), m('outstanding', 'Outstanding')], rows };
  },
};

const expenseReport = {
  key: 'expenses', group: 'Finance', title: 'Expense report', description: 'Expenses by category for the period.', params: ['dateRange'],
  build(p) {
    const list = db.filter('expenses', (e) => inRange(e.date, p));
    const total = sumBy(list, (e) => e.amount) || 1;
    const rows = Object.entries(groupBy(list, (e) => db.get('expenseCategories', e.categoryId)?.name || '—'))
      .map(([name, items]) => ({ name, count: items.length, amount: sumBy(items, (e) => e.amount), cash: sumBy(items.filter((e) => e.paidFrom !== 'bank'), (e) => e.amount) }))
      .map((r) => ({ ...r, share: round2((r.amount / total) * 100) })).sort((a, b) => b.amount - a.amount);
    return {
      summary: [{ label: 'Total expenses', value: money(sum(rows, (r) => r.amount)) }, { label: 'Entries', value: String(list.length) }],
      chart: donutChart({ items: rows.map((r, i) => ({ label: r.name, value: r.amount, color: COLORS[i % COLORS.length] })), size: 150, fmt: (v) => money(v, { compact: true }) }),
      columns: [{ key: 'name', label: 'Category' }, { key: 'count', label: 'Entries', align: 'right' }, m('cash', 'Paid in cash'), m('amount', 'Amount'), { key: 'share', label: 'Share', align: 'right', render: (r) => pct(r.share) }],
      rows,
    };
  },
};

const cashbookReport = {
  key: 'cashbook', group: 'Finance', title: 'Cash book', description: 'Cash in and out with running balance.', params: ['dateRange'],
  build(p) {
    const b = cashBook(p.from, p.to);
    return {
      summary: [{ label: 'Opening', value: money(b.opening) }, { label: 'In', value: money(b.totalIn) }, { label: 'Out', value: money(b.totalOut) }, { label: 'Closing', value: money(b.closing) }],
      columns: [{ key: 'date', label: 'Date', render: (r) => date(r.date) }, { key: 'type', label: 'Type' }, { key: 'ref', label: 'Details' }, m('in', 'In'), m('out', 'Out'), m('balance', 'Balance', { total: false })],
      rows: b.rows,
    };
  },
};

const pl = {
  key: 'pl', group: 'Finance', title: 'Profit & loss', description: 'Revenue, cost of sales, expenses and net profit.', params: ['dateRange'],
  build(p) {
    const r = profitLoss(p.from, p.to);
    const line = (label, amount, kind = '') => ({ label, amount, kind });
    const rows = [line('Fuel sales', r.fuelRevenue), line('Shop & lubricant sales', r.shopRevenue), line('Gross sales', r.grossSales, 'total'), line('Sales tax included', -r.tax),
      line('Net sales', r.netSales, 'total'), line('Fuel cost of sales', -r.fuelCogs), line('Shop cost of sales', -r.shopCogs), line('Gross profit', r.grossProfit, 'total'),
      ...r.expenses.map((e) => line(e.label, -e.amount)), line('Payroll (pro-rated)', -r.payroll), line('Net profit', r.net, 'total')];
    return {
      summary: [{ label: 'Net sales', value: money(r.netSales) }, { label: 'Gross profit', value: money(r.grossProfit) }, { label: 'Gross margin', value: pct(r.marginPct) }, { label: 'Net profit', value: money(r.net) }],
      columns: [{ key: 'label', label: 'Line', render: (x) => (x.kind ? h('strong', x.label) : x.label), csv: (x) => x.label }, { key: 'amount', label: 'Amount', align: 'right', render: (x) => h('span', { class: [x.kind && 'strong', x.amount < 0 && 'neg'] }, money(x.amount)), csv: (x) => x.amount }],
      rows, unsorted: true,
    };
  },
};

const audit = {
  key: 'audit', group: 'System', title: 'Audit log', description: 'Who changed what, and when.', params: ['dateRange'],
  build(p) {
    const rows = db.filter('auditLog', (a) => inRange(dateOf(a.at), p)).map((a) => ({ ...a, user: userName(a.userId) }));
    return {
      summary: [{ label: 'Events', value: String(rows.length) }, { label: 'Users', value: String(new Set(rows.map((r) => r.userId)).size) }],
      columns: [{ key: 'at', label: 'When', render: (r) => dateTime(r.at) }, { key: 'user', label: 'User' }, { key: 'action', label: 'Action', render: (r) => statusBadge(r.action), csv: (r) => r.action }, { key: 'collection', label: 'Area' }, { key: 'summary', label: 'Record' }],
      rows,
    };
  },
};

export const FINANCE_REPORTS = [stock, stockMoves, customerAgeing, customerStatement, supplierOut, expenseReport, cashbookReport, pl, audit];
