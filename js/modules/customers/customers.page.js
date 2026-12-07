// Customers & credit: receivables overview, accounts list, invoices and payments.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { navigate, refresh } from '../../core/router.js';
import { money, date, pct } from '../../core/format.js';
import { pageHeader, kpi, card, button, badge, statusBadge, progress } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { filterBar, stackBar } from '../../components/widgets.js';
import { confirm, toast } from '../../components/overlay.js';
import { openResourceForm } from '../shared/resource.js';
import { urlTabs } from '../../components/page-tabs.js';
import { customerSummary, ageing, unbilledSales, createInvoice, invoiceStatus } from '../../services/credit.js';
import { creditAmount } from '../../services/sales.js';
import { customerName } from '../../services/station.js';
import { sumBy } from '../../services/calc.js';
import { CUSTOMER_RESOURCE } from './customer-forms.js';

// Older buckets get the alarm colours; current balances stay neutral.
const AGE_COLORS = ['var(--series-3)', 'var(--series-2)', 'var(--warning-fill)', 'var(--danger)'];

function accountRows() {
  return db.all('customers').map((c) => {
    const s = customerSummary(c);
    const age = ageing(c.id);
    const overdue = db.filter('invoices', (i) => i.customerId === c.id).some((i) => invoiceStatus(i).status === 'overdue');
    return { ...c, ...s, age, overdue, unbilled: sumBy(unbilledSales(c.id), creditAmount) };
  });
}

function kpis(rows) {
  const overdueAmt = sumBy(db.all('invoices'), (i) => { const st = invoiceStatus(i); return st.status === 'overdue' ? st.due : 0; });
  return h('div', { class: 'grid kpis' },
    kpi({ label: 'Total receivable', value: money(sum(rows, (r) => r.outstanding)), hint: `${rows.length} credit accounts` }),
    kpi({ label: 'Overdue invoices', value: money(overdueAmt), alarm: overdueAmt > 0 }),
    kpi({ label: 'Accounts over limit', value: String(rows.filter((r) => r.overLimit).length), alarm: rows.some((r) => r.overLimit), hint: 'Credit sales blocked at the POS' }),
    kpi({ label: 'Unbilled credit sales', value: money(sum(rows, (r) => r.unbilled)), hint: 'Ready to invoice' }));
}

function ageCell(age) {
  const entries = Object.entries(age);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return h('span', { class: 'xs muted' }, 'Nothing owed');
  const old = entries.slice(1).reduce((a, [, v]) => a + v, 0);
  const title = entries.map(([k, v]) => `${k} days: ${money(v)}`).join(', ');
  return h('div', { class: 'age-cell' }, stackBar(entries.map(([k, v], i) => ({ value: v, color: AGE_COLORS[i], label: k })), title),
    h('span', { class: ['xs', old > 0 ? 'warn-text strong' : 'muted'] }, old > 0 ? `${money(old, { compact: true })} older than 30 days` : 'All within 30 days'));
}

const ageLegend = () => h('div', { class: 'age-legend' }, ['0-30', '31-60', '61-90', '90+'].map((k, i) => h('span', {}, h('i', { style: { background: AGE_COLORS[i] } }), `${k} days`)));

function accountsTable(rows) {
  return table({
    rows, sortKey: 'outstanding', onRowClick: (r) => navigate(`/customers/${r.id}`),
    columns: [
      { key: 'name', label: 'Customer', render: (r) => h('div', {}, h('div', { class: 'strong' }, r.name), h('div', { class: 'xs muted' }, r.phone)) },
      { key: 'type', label: 'Type', render: (r) => h('span', { class: 'small' }, r.type.replace(/^\w/, (c) => c.toUpperCase())) },
      { key: 'creditLimit', label: 'Limit', align: 'right', render: (r) => money(r.creditLimit) },
      { key: 'outstanding', label: 'Outstanding', align: 'right', render: (r) => h('span', { class: ['strong', r.overLimit && 'neg'] }, money(r.outstanding)), total: (all) => money(sum(all, (r) => r.outstanding)) },
      { key: 'utilisation', label: 'Limit used', width: '140px', render: (r) => h('div', { class: 'limit-cell' }, progress(Math.min(100, r.utilisation), r.overLimit ? 'var(--danger)' : r.utilisation > 80 ? 'var(--warning-fill)' : 'var(--text-muted)'), h('span', { class: ['xs', r.overLimit ? 'neg strong' : 'muted'] }, pct(r.utilisation, 0))) },
      { key: 'age', label: 'Age of balance', sortable: false, render: (r) => ageCell(r.age) },
      { key: 'status', label: 'Status', sort: (r) => (r.overLimit ? 2 : r.overdue ? 1 : 0), render: (r) => h('div', { class: 'row wrap' }, r.overLimit && badge('Over limit', 'danger'), r.overdue && badge('Overdue', 'warning'), !r.overLimit && !r.overdue && h('span', { class: 'small muted' }, 'In good standing'), r.active === false && badge('Inactive')) },
    ],
  });
}

function invoicesView(query) {
  const state = { q: query.q || '', status: '' };
  const host = h('div');
  const draw = () => {
    const rows = db.all('invoices').map((i) => ({ ...i, ...invoiceStatus(i), customer: customerName(i.customerId) }))
      .filter((i) => (!state.status || i.status === state.status) && (!state.q || `${i.number} ${i.customer}`.toLowerCase().includes(state.q.toLowerCase())));
    host.replaceChildren(table({
      rows, sortKey: 'date', onRowClick: (r) => navigate(`/customers/${r.customerId}?tab=invoices`),
      columns: [
        { key: 'number', label: 'Invoice', render: (r) => h('span', { class: 'strong' }, r.number) },
        { key: 'customer', label: 'Customer' },
        { key: 'date', label: 'Date', render: (r) => date(r.date) },
        { key: 'period', label: 'Period', sortable: false, render: (r) => h('span', { class: 'small muted' }, `${date(r.periodFrom)} – ${date(r.periodTo)}`) },
        { key: 'dueDate', label: 'Due', render: (r) => date(r.dueDate) },
        { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount), total: (all) => money(sum(all, (r) => r.amount)) },
        { key: 'due', label: 'Balance due', align: 'right', render: (r) => money(r.due), total: (all) => money(sum(all, (r) => r.due)) },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
      ],
    }));
  };
  draw();
  return card({
    title: 'Invoices', flush: true,
    body: [filterBar({ search: 'Search invoice or customer…', values: state, filters: [{ key: 'status', label: 'Statuses', options: ['open', 'partial', 'overdue', 'paid'].map((s) => ({ value: s, label: s })) }], onChange: (v) => { Object.assign(state, v); draw(); } }), host],
  });
}

function paymentsView() {
  const rows = db.all('customerPayments').map((p) => ({ ...p, customer: customerName(p.customerId) }));
  return card({
    title: 'Payments received', flush: true,
    body: table({
      rows, sortKey: 'date', onRowClick: (r) => navigate(`/customers/${r.customerId}`),
      columns: [
        { key: 'date', label: 'Date', render: (r) => date(r.date) },
        { key: 'customer', label: 'Customer' },
        { key: 'method', label: 'Method', render: (r) => r.method.replace(/^\w/, (c) => c.toUpperCase()) },
        { key: 'ref', label: 'Reference' },
        { key: 'amount', label: 'Amount', align: 'right', render: (r) => h('span', { class: 'strong' }, money(r.amount)), total: (all) => money(sum(all, (r) => r.amount)) },
      ],
    }),
  });
}

async function generateInvoices() {
  const due = db.all('customers').filter((c) => unbilledSales(c.id).length);
  if (!due.length) return toast('No unbilled credit sales', 'info');
  const total = sumBy(due, (c) => sumBy(unbilledSales(c.id), creditAmount));
  if (!(await confirm({ title: 'Generate invoices?', message: `Create ${due.length} invoices for ${money(total)} of unbilled credit sales up to today.`, okLabel: 'Generate' }))) return;
  due.forEach((c) => createInvoice(c.id));
  toast(`${due.length} invoices generated`);
  navigate('/customers?tab=invoices');
}

export function render(el, _params, query) {
  const tab = query.tab || 'accounts';
  const rows = accountRows();
  const actions = [
    can('customers.edit') && button({ label: 'Generate invoices', icon: 'file', onClick: generateInvoices }),
    can('customers.edit') && button({ label: 'New customer', icon: 'plus', variant: 'primary', onClick: () => openResourceForm(CUSTOMER_RESOURCE, null, refresh) }),
  ];
  const views = {
    accounts: () => card({ title: 'Credit accounts', sub: 'Open a customer for the ledger, vehicles, statement and payments', actions: [ageLegend()], flush: true, body: accountsTable(rows) }),
    invoices: () => invoicesView(query),
    payments: paymentsView,
  };
  el.append(
    pageHeader({ title: 'Customers & credit', desc: 'Fleet and company accounts, credit limits, invoicing and collections.', actions }),
    kpis(rows),
    urlTabs({ base: '/customers', active: tab, items: [{ key: 'accounts', label: 'Accounts' }, { key: 'invoices', label: 'Invoices' }, { key: 'payments', label: 'Payments' }] }),
    (views[tab] || views.accounts)(),
  );
}
