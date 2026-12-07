// Purchases: purchase orders, fuel deliveries, supplier bills, payments and suppliers.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh, navigate } from '../../core/router.js';
import { money, date, litres } from '../../core/format.js';
import { pageHeader, kpi, card, button, badge, statusBadge } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { form } from '../../components/form.js';
import { openDrawer, toast, confirm } from '../../components/overlay.js';
import { defineResource, resourceView } from '../../components/resource.js';
import { urlTabs } from '../../components/page-tabs.js';
import { supplierName } from '../../services/station.js';
import { poTotal, receivePO, paySupplier, supplierOutstanding, supplierSummary } from '../../services/purchase.js';
import { sumBy } from '../../services/calc.js';
import { today, addDays } from '../../core/time.js';
import { openPODrawer, openPOView } from './po-drawer.js';

export const SUPPLIERS = defineResource({
  title: 'Suppliers', singular: 'supplier', collection: 'suppliers', icon: 'truck', permissions: { edit: 'purchases.edit' },
  defaults: { termsDays: 14, openingBalance: 0 }, search: ['name', 'contact'],
  columns: [
    { key: 'name', label: 'Supplier', render: (r) => h('div', {}, h('div', { class: 'strong' }, r.name), h('div', { class: 'xs muted' }, r.kind || '')) },
    { key: 'contact', label: 'Contact', render: (r) => h('div', {}, r.contact, h('div', { class: 'xs muted' }, r.phone)) },
    { key: 'termsDays', label: 'Terms', render: (r) => `${r.termsDays} days` },
    { key: 'outstanding', label: 'Payable', align: 'right', sort: (r) => supplierOutstanding(r.id), render: (r) => h('span', { class: 'strong' }, money(supplierOutstanding(r.id))) },
    { key: 'status', label: '', sortable: false, render: (r) => (supplierSummary(r).hasOverdue && supplierOutstanding(r.id) > 0 ? badge('Bills due', 'warning') : badge('OK', 'success')) },
  ],
  fields: [
    { key: 'name', label: 'Supplier name', required: true, span: 2 },
    { key: 'kind', label: 'Category', type: 'select', options: ['Fuel', 'Lubricants', 'Shop', 'Services'] },
    { key: 'contact', label: 'Contact person' },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'taxId', label: 'Tax ID' },
    { key: 'termsDays', label: 'Payment terms (days)', type: 'number', min: 0, required: true },
    { key: 'openingBalance', label: 'Opening balance', type: 'money', min: 0 },
  ],
});

function ordersView() {
  const editable = can('purchases.edit');
  const receive = async (po) => {
    if (!(await confirm({ title: `Receive ${po.number}?`, message: 'Stock will be added at the order cost, product WAC updated and a supplier bill created.', okLabel: 'Receive goods' }))) return;
    receivePO(po.id);
    toast(`${po.number} received into stock`);
    refresh();
  };
  const markSent = (po) => { db.update('purchaseOrders', po.id, { status: 'sent' }); toast(`${po.number} marked as sent`); refresh(); };
  const actionsFor = (po) => (!editable ? [] : [
    po.status === 'draft' && { label: 'Mark as sent', icon: 'upload', onClick: () => markSent(po) },
    ['draft', 'sent', 'partial'].includes(po.status) && { label: 'Receive goods', icon: 'box', variant: 'primary', onClick: () => receive(po) },
  ].filter(Boolean));
  return card({
    title: 'Purchase orders', sub: 'Shop and lubricant restocking', flush: true,
    actions: editable && button({ label: 'New order', icon: 'plus', variant: 'primary', size: 'sm', onClick: () => openPODrawer(refresh) }),
    body: table({
      rows: db.all('purchaseOrders').map((po) => ({ ...po, total: poTotal(po), supplier: supplierName(po.supplierId) })), sortKey: 'date',
      onRowClick: (po) => openPOView(po, actionsFor(po)),
      columns: [
        { key: 'number', label: 'PO', render: (r) => h('span', { class: 'strong' }, r.number) },
        { key: 'date', label: 'Date', render: (r) => date(r.date) },
        { key: 'supplier', label: 'Supplier' },
        { key: 'lines', label: 'Items', align: 'right', sort: (r) => r.lines.length, render: (r) => r.lines.length },
        { key: 'expectedDate', label: 'Expected', render: (r) => date(r.expectedDate) },
        { key: 'total', label: 'Total', align: 'right', render: (r) => money(r.total), total: (all) => money(sum(all, (r) => r.total)) },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        { key: 'act', label: '', sortable: false, render: (r) => h('div', { class: 'row', onClick: (e) => e.stopPropagation() }, actionsFor(r).map((a) => button({ ...a, size: 'sm' }))) },
      ],
    }),
  });
}

function deliveriesView() {
  const rows = db.all('fuelReceipts').map((r) => ({ ...r, tank: db.get('tanks', r.tankId), supplier: supplierName(r.supplierId) }));
  return card({
    title: 'Fuel deliveries', sub: 'Recorded from Tanks & Wet Stock · shortage = invoiced − received by dip', flush: true,
    actions: can('tanks.receive') && button({ label: 'Record delivery', icon: 'truck', size: 'sm', onClick: () => navigate('/tanks') }),
    body: table({
      rows, sortKey: 'date', onRowClick: (r) => navigate(`/tanks/${r.tankId}`),
      columns: [
        { key: 'number', label: 'Receipt', render: (r) => h('span', { class: 'strong' }, r.number) },
        { key: 'date', label: 'Date', render: (r) => date(r.date) },
        { key: 'tank', label: 'Tank', sort: (r) => r.tank?.code, render: (r) => `${r.tank?.code} · ${db.get('products', r.tank?.productId)?.name}` },
        { key: 'invoiceNo', label: 'Supplier inv.' },
        { key: 'tankerNo', label: 'Tanker' },
        { key: 'invoicedLitres', label: 'Invoiced', align: 'right', render: (r) => litres(r.invoicedLitres), total: (all) => litres(sum(all, (r) => r.invoicedLitres)) },
        { key: 'receivedLitres', label: 'Received', align: 'right', render: (r) => litres(r.receivedLitres), total: (all) => litres(sum(all, (r) => r.receivedLitres)) },
        { key: 'shortage', label: 'Shortage', align: 'right', render: (r) => (r.shortage > 30 ? badge(litres(r.shortage), 'danger') : h('span', { class: 'muted' }, litres(r.shortage))), total: (all) => litres(sum(all, (r) => r.shortage)) },
        { key: 'value', label: 'Value', align: 'right', sort: (r) => r.invoicedLitres * r.costPerLitre, render: (r) => money(r.invoicedLitres * r.costPerLitre) },
      ],
    }),
  });
}

function billsView() {
  const paidPool = {};
  db.all('suppliers').forEach((s) => { paidPool[s.id] = sumBy(db.filter('supplierPayments', (p) => p.supplierId === s.id), (p) => p.amount) - (s.openingBalance || 0); });
  const rows = db.all('supplierBills').sort((a, b) => a.date.localeCompare(b.date)).map((b) => {
    const applied = Math.max(0, Math.min(paidPool[b.supplierId], b.amount));
    paidPool[b.supplierId] -= applied;
    const due = b.amount - applied;
    const status = due <= 0.01 ? 'paid' : b.dueDate < today() ? 'overdue' : applied > 0 ? 'partial' : 'open';
    return { ...b, supplier: supplierName(b.supplierId), due, status };
  });
  return card({
    title: 'Supplier bills', sub: 'Payments are allocated to the oldest bills first', flush: true,
    body: table({
      rows, sortKey: 'date',
      columns: [
        { key: 'number', label: 'Bill', render: (r) => h('span', { class: 'strong' }, r.number) },
        { key: 'date', label: 'Date', render: (r) => date(r.date) },
        { key: 'supplier', label: 'Supplier' },
        { key: 'ref', label: 'Reference' },
        { key: 'dueDate', label: 'Due', render: (r) => date(r.dueDate) },
        { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount), total: (all) => money(sum(all, (r) => r.amount)) },
        { key: 'due', label: 'Balance', align: 'right', render: (r) => money(r.due), total: (all) => money(sum(all, (r) => r.due)) },
        { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
      ],
    }),
  });
}

function openPayDrawer() {
  const first = db.all('suppliers').sort((a, b) => supplierOutstanding(b.id) - supplierOutstanding(a.id))[0];
  const f = form({
    values: { supplierId: first?.id, date: today(), amount: first ? supplierOutstanding(first.id) : null, method: 'bank' },
    onChange: (v, el) => {
      const hint = el.querySelector('[data-key="supplierId"] .hint');
      if (hint) hint.textContent = `Outstanding ${money(supplierOutstanding(v.supplierId))}`;
    },
    fields: [
      { key: 'supplierId', label: 'Supplier', type: 'select', ref: 'suppliers', required: true, hint: first ? `Outstanding ${money(supplierOutstanding(first.id))}` : '' },
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'amount', label: 'Amount', type: 'money', min: 0.01, required: true },
      { key: 'method', label: 'Method', type: 'select', required: true, options: [{ value: 'bank', label: 'Bank transfer' }, { value: 'cheque', label: 'Cheque' }, { value: 'cash', label: 'Cash' }] },
      { key: 'ref', label: 'Reference', span: 2 },
    ],
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    paySupplier(v);
    toast(`Paid ${money(v.amount)} to ${supplierName(v.supplierId)}`);
    d.close();
    refresh();
  };
  const d = openDrawer({ title: 'Pay supplier', body: f.el, actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Record payment', variant: 'primary', icon: 'check', onClick: save })] });
}

function paymentsView() {
  return card({
    title: 'Supplier payments', flush: true,
    actions: can('purchases.edit') && button({ label: 'Pay supplier', icon: 'wallet', variant: 'primary', size: 'sm', onClick: openPayDrawer }),
    body: table({
      rows: db.all('supplierPayments').map((p) => ({ ...p, supplier: supplierName(p.supplierId) })), sortKey: 'date',
      columns: [
        { key: 'date', label: 'Date', render: (r) => date(r.date) },
        { key: 'supplier', label: 'Supplier' },
        { key: 'method', label: 'Method', render: (r) => badge(r.method, 'primary') },
        { key: 'ref', label: 'Reference' },
        { key: 'amount', label: 'Amount', align: 'right', render: (r) => h('span', { class: 'strong' }, money(r.amount)), total: (all) => money(sum(all, (r) => r.amount)) },
      ],
    }),
  });
}

function kpis() {
  const t = today();
  const payable = sumBy(db.all('suppliers'), (s) => supplierOutstanding(s.id));
  const monthStart = `${t.slice(0, 7)}-01`;
  const last30 = db.filter('fuelReceipts', (r) => r.date >= addDays(t, -30));
  return h('div', { class: 'grid kpis' },
    kpi({ label: 'Total payable', value: money(payable), icon: 'wallet', hint: `${db.all('suppliers').length} suppliers` }),
    kpi({ label: 'Open purchase orders', value: String(db.filter('purchaseOrders', (p) => ['draft', 'sent', 'partial'].includes(p.status)).length), icon: 'cart', tone: 'info' }),
    kpi({ label: 'Fuel received (30 days)', value: litres(sumBy(last30, (r) => r.receivedLitres), { compact: true }), icon: 'truck', tone: 'success', hint: `${last30.length} deliveries` }),
    kpi({ label: 'Delivery shortages (30 days)', value: litres(sumBy(last30, (r) => Math.max(0, r.shortage))), icon: 'alert', tone: 'danger', hint: `Purchases this month ${money(sumBy(db.filter('supplierBills', (b) => b.date >= monthStart), (b) => b.amount), { compact: true })}` }));
}

export function render(el, _params, query) {
  const tab = query.tab || 'orders';
  const views = { orders: ordersView, deliveries: deliveriesView, bills: billsView, payments: paymentsView, suppliers: () => resourceView(SUPPLIERS) };
  el.append(
    pageHeader({
      title: 'Purchases', desc: 'Purchase orders, fuel deliveries, supplier bills and payments.',
      actions: [can('purchases.edit') && button({ label: 'Pay supplier', icon: 'wallet', onClick: openPayDrawer }), can('purchases.edit') && button({ label: 'New order', icon: 'plus', variant: 'primary', onClick: () => openPODrawer(refresh) })],
    }),
    kpis(),
    urlTabs({ base: '/purchases', active: tab, items: [{ key: 'orders', label: 'Purchase orders' }, { key: 'deliveries', label: 'Fuel deliveries' }, { key: 'bills', label: 'Supplier bills' }, { key: 'payments', label: 'Payments' }, { key: 'suppliers', label: 'Suppliers' }] }),
    (views[tab] || views.orders)(),
  );
}
