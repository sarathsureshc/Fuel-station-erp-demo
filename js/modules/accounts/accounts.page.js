// Cash & Bank: derived cash book, bank book and profit & loss for a period.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh, navigate } from '../../core/router.js';
import { money, date, pct, monthName } from '../../core/format.js';
import { pageHeader, kpi, card, button, badge, seg } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { barChart } from '../../components/chart.js';
import { urlTabs, rangeInputs } from '../../components/page-tabs.js';
import { cashBook, bankBook, cashBalance, bankBalance, profitLoss } from '../../services/cashbook.js';
import { today, addDays, monthOf, addMonths, monthDays } from '../../core/time.js';

const TYPE_TONE = { 'Shift cash': 'success', 'Customer receipt': 'success', 'Card / mobile settlement': 'success', 'Cash deposit': 'primary', 'Bank deposit': 'primary', Expense: 'warning', Payroll: 'info', 'Supplier payment': 'danger', 'Salary advance': 'accent', 'Staff loan': 'accent', 'Bank charges': 'warning' };

function bookTable(b) {
  return table({
    rows: b.rows.map((r, i) => ({ ...r, i })), sortKey: 'date', sortDir: 'desc', pageSize: 30,
    onRowClick: (r) => r.link && navigate(r.link),
    columns: [
      { key: 'date', label: 'Date', sort: (r) => r.i, render: (r) => date(r.date) },
      { key: 'type', label: 'Type', render: (r) => badge(r.type, TYPE_TONE[r.type] || '') },
      { key: 'ref', label: 'Details' },
      { key: 'in', label: 'In', align: 'right', render: (r) => (r.in ? h('span', { class: 'up' }, money(r.in)) : ''), total: () => money(b.totalIn) },
      { key: 'out', label: 'Out', align: 'right', render: (r) => (r.out ? h('span', { class: 'neg' }, money(r.out)) : ''), total: () => money(b.totalOut) },
      { key: 'balance', label: 'Balance', align: 'right', render: (r) => h('span', { class: 'strong' }, money(r.balance)), total: () => money(b.closing) },
    ],
  });
}

function bookView(kind, range) {
  const b = kind === 'cash' ? cashBook(range.from, range.to) : bankBook(range.from, range.to);
  return h('div', { class: 'stack' },
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Opening balance', value: money(b.opening), icon: 'wallet' }),
      kpi({ label: 'Money in', value: money(b.totalIn), icon: 'download', tone: 'success' }),
      kpi({ label: 'Money out', value: money(b.totalOut), icon: 'upload', tone: 'danger' }),
      kpi({ label: 'Closing balance', value: money(b.closing), icon: kind === 'cash' ? 'cash' : 'bank', tone: 'accent' })),
    card({ title: kind === 'cash' ? 'Cash book' : 'Bank book', sub: kind === 'cash' ? 'Derived from shift settlements, receipts, expenses, payroll and deposits' : 'Operating account · deposits, settlements, transfers and charges', flush: true, body: bookTable(b) }));
}

function plLine(label, value, cls = '') {
  return h('tr', { class: cls }, h('td', label), h('td', { class: value < 0 ? 'neg' : '' }, money(value)));
}

function plView(range) {
  const pl = profitLoss(range.from, range.to);
  const statement = h('table', { class: 'pl-table' }, h('tbody',
    plLine('Fuel sales', pl.fuelRevenue), plLine('Shop & lubricant sales', pl.shopRevenue), plLine('Gross sales', pl.grossSales, 'total'),
    plLine('Less: sales tax included', -pl.tax, 'sub'), plLine('Net sales', pl.netSales, 'total'),
    plLine('Fuel cost of sales', -pl.fuelCogs, 'sub'), plLine('Shop cost of sales', -pl.shopCogs, 'sub'), plLine('Gross profit', pl.grossProfit, 'total'),
    pl.expenses.map((e) => plLine(e.label, -e.amount, 'sub')), plLine('Payroll (pro-rated)', -pl.payroll, 'sub'), plLine('Operating expenses', -pl.opex, 'total'),
    plLine('Net profit', pl.net, 'grand')));
  const chart = barChart({
    labels: ['Net sales', 'Cost of sales', 'Gross profit', 'Operating exp.', 'Net profit'],
    series: [{ name: 'Amount', color: 'var(--primary)', values: [pl.netSales, pl.cogs, pl.grossProfit, pl.opex, Math.max(0, pl.net)] }],
    stacked: false, fmt: (v) => money(v, { compact: true }), height: 240,
  });
  return h('div', { class: 'stack' },
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Net sales', value: money(pl.netSales, { compact: true }), icon: 'trending', hint: `${pl.days} days` }),
      kpi({ label: 'Gross profit', value: money(pl.grossProfit, { compact: true }), icon: 'chart', tone: 'success', hint: `${pct(pl.marginPct)} margin` }),
      kpi({ label: 'Operating expenses', value: money(pl.opex, { compact: true }), icon: 'file', tone: 'warning' }),
      kpi({ label: 'Net profit', value: money(pl.net, { compact: true }), icon: 'award', tone: pl.net >= 0 ? 'accent' : 'danger', hint: pl.netSales ? `${pct((pl.net / pl.netSales) * 100)} of net sales` : '' })),
    h('div', { class: 'grid c2' }, card({ title: 'Profit & loss statement', sub: `${date(pl.from)} – ${date(pl.to)}`, body: statement }), card({ title: 'Where the money goes', body: chart })));
}

function openBankTxn() {
  const f = form({
    values: { date: today(), type: 'deposit', bankAccountId: db.all('bankAccounts')[0]?.id },
    fields: [
      { key: 'bankAccountId', label: 'Account', type: 'select', ref: 'bankAccounts', required: true },
      { key: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'deposit', label: 'Cash deposit (cash → bank)' }, { value: 'withdrawal', label: 'Withdrawal (bank → cash)' }, { value: 'settlement', label: 'Card / mobile settlement' }, { value: 'charge', label: 'Bank charge' }] },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'amount', label: 'Amount', type: 'money', min: 0.01, required: true },
      { key: 'ref', label: 'Reference', span: 2 },
    ],
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    db.insert('bankTxns', v);
    toast('Bank transaction recorded');
    d.close();
    refresh();
  };
  const d = openDrawer({ title: 'New bank transaction', body: f.el, actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Save', variant: 'primary', icon: 'check', onClick: save })] });
}

function presets(tab, range) {
  const m = monthOf(today());
  const opts = {
    month: { from: `${m}-01`, to: today() },
    last: { from: monthDays(addMonths(m, -1))[0], to: monthDays(addMonths(m, -1)).at(-1) },
    d30: { from: addDays(today(), -29), to: today() },
  };
  const active = Object.keys(opts).find((k) => opts[k].from === range.from && opts[k].to === range.to);
  const go = (r) => navigate(`/accounts?tab=${tab}&from=${r.from}&to=${r.to}`);
  return h('div', { class: 'row wrap' },
    seg({ items: [{ key: 'month', label: 'This month' }, { key: 'last', label: monthName(addMonths(m, -1)).split(' ')[0] }, { key: 'd30', label: 'Last 30 days' }], active, onChange: (k) => go(opts[k]) }),
    rangeInputs({ ...range, onChange: go }));
}

export function render(el, _params, query) {
  const tab = query.tab || 'cash';
  const range = { from: query.from || addDays(today(), -29), to: query.to || today() };
  el.append(
    pageHeader({
      title: 'Cash & Bank', desc: 'Cash on hand, bank balance and profitability.',
      actions: [can('accounts.edit') && button({ label: 'Bank transaction', icon: 'bank', variant: 'primary', onClick: openBankTxn }), button({ label: 'Day close', icon: 'lock', onClick: () => navigate('/day-close') })],
    }),
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Cash on hand (now)', value: money(cashBalance()), icon: 'cash', tone: 'accent', hint: 'Safe + tills after deposits' }),
      kpi({ label: 'Bank balance (now)', value: money(bankBalance()), icon: 'bank', tone: 'info', hint: db.all('bankAccounts')[0]?.bank })),
    h('div', { class: 'row between wrap' },
      urlTabs({ base: '/accounts', active: tab, extra: `&from=${range.from}&to=${range.to}`, items: [{ key: 'cash', label: 'Cash book' }, { key: 'bank', label: 'Bank' }, { key: 'pl', label: 'Profit & loss' }] }),
      presets(tab, range)),
    tab === 'pl' ? plView(range) : bookView(tab === 'bank' ? 'bank' : 'cash', range),
  );
}
