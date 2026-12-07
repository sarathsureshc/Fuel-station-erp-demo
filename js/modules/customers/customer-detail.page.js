// Customer account: stats, ledger, ageing, invoices, unbilled sales, vehicles, statement printing.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh, navigate } from '../../core/router.js';
import { money, date, dateTime, litres, pct } from '../../core/format.js';
import { pageHeader, card, button, badge, statusBadge, avatar, statList, progress, emptyState } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { printDoc, toast, confirm } from '../../components/overlay.js';
import { docShell } from '../../components/widgets.js';
import { openResourceForm, resourceView } from '../shared/resource.js';
import { urlTabs } from '../../components/page-tabs.js';
import { ledger, ageing, customerSummary, unbilledSales, createInvoice, invoiceStatus } from '../../services/credit.js';
import { creditAmount } from '../../services/sales.js';
import { productName } from '../../services/station.js';
import { AGE_BUCKETS, sumBy } from '../../services/calc.js';
import { dateOf } from '../../core/time.js';
import { CUSTOMER_RESOURCE, vehicleResource, openPaymentDrawer } from './customer-forms.js';

const plate = (id) => db.get('vehicles', id)?.plate || '—';

function header(c, s) {
  return card({
    body: h('div', { class: 'profile-head' },
      avatar(c.name, 'lg'),
      h('div', { class: 'grow' },
        h('div', { class: 'row wrap' }, h('h1', c.name), badge(c.type, 'primary'), s.overLimit && badge('Over credit limit', 'danger'), c.active === false && badge('Inactive')),
        h('div', { class: 'small muted' }, [c.phone, c.email, c.taxId && `Tax ID ${c.taxId}`, `${c.termsDays}-day terms`].filter(Boolean).join(', '))),
      h('div', { class: 'mini-stats' },
        h('div', {}, h('b', { class: s.overLimit ? 'neg' : '' }, money(s.outstanding)), h('span', 'Outstanding')),
        h('div', {}, h('b', money(c.creditLimit)), h('span', 'Credit limit')),
        h('div', { class: 'minw-lg' }, h('b', pct(s.utilisation, 0)), progress(s.utilisation, s.overLimit ? 'var(--danger)' : 'var(--primary)'), h('span', 'Utilisation')))),
  });
}

function ageingCard(c) {
  const age = ageing(c.id);
  const total = sumBy(Object.values(age), (v) => v) || 1;
  const tone = { '0-30': 'var(--success)', '31-60': 'var(--accent)', '61-90': 'var(--warning)', '90+': 'var(--danger)' };
  return card({
    title: 'Ageing', sub: 'Outstanding by age (payments cleared oldest first)',
    body: h('div', { class: 'stack' }, AGE_BUCKETS.map((b) => h('div', { class: 'stack tight' },
      h('div', { class: 'row between small' }, h('span', `${b} days`), h('span', { class: 'strong num' }, money(age[b]))),
      progress((age[b] / total) * 100, tone[b])))),
  });
}

function ledgerTable(c) {
  const rows = ledger(c.id).map((r, i) => ({ ...r, i }));
  return table({
    rows, sortKey: 'date', sortDir: 'desc', pageSize: 15,
    columns: [
      { key: 'date', label: 'Date', sort: (r) => r.i, render: (r) => (r.type === 'Opening balance' ? '—' : dateTime(r.date)) },
      { key: 'type', label: 'Type', render: (r) => (r.type === 'Payment' ? badge('Payment', 'success') : r.type === 'Sale' ? badge('Sale', 'info') : badge(r.type)) },
      { key: 'ref', label: 'Reference', render: (r) => [r.ref, r.vehicleId ? `, ${plate(r.vehicleId)}` : ''].join('') },
      { key: 'debit', label: 'Charge', align: 'right', render: (r) => (r.debit ? money(r.debit) : '') },
      { key: 'credit', label: 'Paid', align: 'right', render: (r) => (r.credit ? h('span', { class: 'up' }, money(r.credit)) : '') },
      { key: 'balance', label: 'Balance', align: 'right', render: (r) => h('span', { class: 'strong' }, money(r.balance)) },
    ],
  });
}

function invoiceTable(c) {
  const rows = db.filter('invoices', (i) => i.customerId === c.id).map((i) => ({ ...i, ...invoiceStatus(i) }));
  return table({
    rows, sortKey: 'date', empty: emptyState({ icon: 'file', title: 'No invoices yet', text: 'Generate an invoice from unbilled credit sales.' }),
    columns: [
      { key: 'number', label: 'Invoice', render: (r) => h('span', { class: 'strong' }, r.number) },
      { key: 'date', label: 'Date', render: (r) => date(r.date) },
      { key: 'dueDate', label: 'Due', render: (r) => date(r.dueDate) },
      { key: 'sales', label: 'Sales', align: 'right', sort: (r) => r.saleIds.length, render: (r) => r.saleIds.length },
      { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount) },
      { key: 'due', label: 'Balance', align: 'right', render: (r) => money(r.due) },
      { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
      { key: 'print', label: '', sortable: false, render: (r) => button({ icon: 'printer', size: 'sm', variant: 'ghost', title: 'Print invoice', onClick: (e) => { e.stopPropagation(); printInvoice(r); } }) },
    ],
  });
}

const saleRow = (s) => ({ ...s, date: s.at, plate: plate(s.vehicleId), product: productName(s.lines[0]?.productId), qty: s.lines[0]?.qty || 0, amount: creditAmount(s) });
const SALE_COLUMNS = [
  { key: 'date', label: 'Date', render: (r) => dateTime(r.at) },
  { key: 'number', label: 'Receipt' },
  { key: 'plate', label: 'Vehicle' },
  { key: 'product', label: 'Product' },
  { key: 'qty', label: 'Qty', align: 'right', render: (r) => litres(r.qty) },
  { key: 'odometer', label: 'Odometer', align: 'right', render: (r) => (r.odometer ? r.odometer.toLocaleString() : '—') },
  { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount), total: (all) => money(sum(all, (r) => r.amount)) },
];

function unbilledCard(c) {
  const rows = unbilledSales(c.id).map(saleRow);
  const make = async () => {
    if (!(await confirm({ title: 'Create invoice?', message: `Invoice ${rows.length} unbilled sales totalling ${money(sum(rows, (r) => r.amount))}.`, okLabel: 'Create invoice' }))) return;
    const inv = createInvoice(c.id);
    toast(`${inv.number} created`);
    navigate(`/customers/${c.id}?tab=invoices`);
  };
  return card({
    title: 'Unbilled credit sales', sub: `${rows.length} sales not yet invoiced`, flush: true,
    actions: rows.length && can('customers.edit') ? button({ label: 'Create invoice', icon: 'file', variant: 'primary', size: 'sm', onClick: make }) : null,
    body: table({ rows, columns: SALE_COLUMNS, sortKey: 'date', empty: emptyState({ icon: 'check', title: 'Everything is invoiced' }) }),
  });
}

function printInvoice(inv) {
  const c = db.get('customers', inv.customerId);
  const sales = inv.saleIds.map((id) => db.get('sales', id)).filter(Boolean).map(saleRow);
  printDoc(docShell({ station: db.settings(),
    title: 'Tax invoice', number: inv.number, dateStr: inv.date,
    body: h('div', {},
      h('p', h('b', 'Bill to: '), c.name, `, ${c.address || ''}, Tax ID ${c.taxId || '—'}`),
      h('p', `Period ${date(inv.periodFrom)} – ${date(inv.periodTo)}, Due ${date(inv.dueDate)}`),
      h('table', h('thead', h('tr', ['Date', 'Receipt', 'Vehicle', 'Product', 'Qty', 'Amount'].map((t) => h('th', t)))),
        h('tbody', sales.map((s) => h('tr', h('td', date(s.at)), h('td', s.number), h('td', s.plate), h('td', s.product), h('td', { class: 'num' }, litres(s.qty)), h('td', { class: 'num' }, money(s.amount))))),
        h('tfoot', h('tr', { class: 'total-row' }, h('td', { colspan: 5 }, `Total (incl. tax ${money(inv.tax)})`), h('td', { class: 'num' }, money(inv.amount))))),
      h('p', 'Please pay by bank transfer quoting the invoice number.')),
  }));
}

function printStatement(c) {
  const rows = ledger(c.id);
  printDoc(docShell({ station: db.settings(),
    title: 'Statement of Account', number: c.name, dateStr: new Date().toISOString().slice(0, 10),
    body: h('div', {},
      h('table', h('thead', h('tr', ['Date', 'Type', 'Reference', 'Charge', 'Paid', 'Balance'].map((t) => h('th', t)))),
        h('tbody', rows.map((r) => h('tr', h('td', r.type === 'Opening balance' ? '' : date(r.date)), h('td', r.type), h('td', r.ref), h('td', { class: 'num' }, r.debit ? money(r.debit) : ''), h('td', { class: 'num' }, r.credit ? money(r.credit) : ''), h('td', { class: 'num' }, money(r.balance)))))),
      h('div', { class: 'two' }, h('div', AGE_BUCKETS.map((b) => h('div', `${b} days: ${money(ageing(c.id)[b])}`))), h('h1', { class: 'text-right' }, `Balance due ${money(rows.at(-1).balance)}`))),
  }));
}

export function render(el, { id }, query) {
  const c = db.get('customers', id);
  if (!c) return el.append(emptyState({ title: 'Customer not found', action: button({ label: 'Back to customers', onClick: () => navigate('/customers') }) }));
  const s = customerSummary(c);
  const tab = query.tab || 'ledger';
  const lastPay = db.filter('customerPayments', (p) => p.customerId === id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const monthSales = sumBy(db.filter('sales', (x) => x.customerId === id && x.status !== 'void' && dateOf(x.at) >= new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)), creditAmount);
  const views = {
    ledger: () => h('div', { class: 'grid c2-1' }, card({ title: 'Account ledger', flush: true, body: ledgerTable(c) }), h('div', { class: 'stack' }, ageingCard(c),
      card({ title: 'Account summary', body: statList([{ label: 'Credit sales (30 days)', value: money(monthSales) }, { label: 'Last payment', value: lastPay ? `${money(lastPay.amount)}, ${date(lastPay.date)}` : '—' }, { label: 'Available credit', value: money(Math.max(0, c.creditLimit - s.outstanding)), tone: s.overLimit ? 'neg' : 'up' }]) }))),
    invoices: () => card({ title: 'Invoices', flush: true, body: invoiceTable(c) }),
    unbilled: () => unbilledCard(c),
    vehicles: () => resourceView(vehicleResource(id)),
  };
  el.append(
    pageHeader({
      title: c.name, crumbs: h('a', { href: '#/customers' }, '← Customers & Credit'),
      actions: [
        button({ label: 'Statement', icon: 'printer', onClick: () => printStatement(c) }),
        can('customers.edit') && button({ label: 'Edit', icon: 'edit', onClick: () => openResourceForm(CUSTOMER_RESOURCE, c, refresh) }),
        can('customers.edit') && button({ label: 'Receive payment', icon: 'wallet', variant: 'primary', onClick: () => openPaymentDrawer(id, refresh) }),
      ],
    }),
    header(c, s),
    urlTabs({ base: `/customers/${id}`, active: tab, items: [{ key: 'ledger', label: 'Ledger' }, { key: 'invoices', label: 'Invoices' }, { key: 'unbilled', label: 'Unbilled sales', count: unbilledSales(id).length || null }, { key: 'vehicles', label: 'Vehicles' }] }),
    (views[tab] || views.ledger)(),
  );
}
