// Tanks & wet stock: gauges, tank table, dips, deliveries and daily reconciliation.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { litres, dateTime, pct, date as fmtDate, money, int } from '../../core/format.js';
import { today, addDays } from '../../core/time.js';
import { navigate, refresh } from '../../core/router.js';
import { pageHeader, card, button, tabs, badge, fuelChip, progress, fuelColor } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { tankGauge } from '../../components/widgets.js';
import { activeTanks, userName, supplierName, productById } from '../../services/station.js';
import { tankStock, daysOfCover, lastDip, reconciliation } from '../../services/tank.js';
import { openDipDrawer, openReceiptDrawer } from './tank-forms.js';

const tankCode = (id) => db.get('tanks', id)?.code || '—';
export const shortageBadge = (r) => (r.shortage > r.invoicedLitres * 0.0025 ? badge(`Short ${litres(r.shortage)}`, 'danger') : r.shortage > 0 ? badge(`${litres(r.shortage)}`, 'warning') : badge('OK', 'success'));
export const reconBadge = (r) => ({ ok: badge('Within tolerance', 'success'), out: badge('Out of tolerance', 'danger'), pending: badge('Awaiting dip', 'warning'), nodata: badge('No dip') }[r.status]);

function tanksTab() {
  const tanks = activeTanks();
  return h('div', { class: 'stack' },
    card({ body: h('div', { class: 'tanks' }, tanks.map((t) => tankGauge({ tank: t, product: db.get('products', t.productId), stock: tankStock(t), onClick: () => navigate(`/tanks/${t.id}`) }))) }),
    card({ flush: true, body: table({
      rows: tanks, footer: false, onRowClick: (t) => navigate(`/tanks/${t.id}`),
      columns: [
        { key: 'code', label: 'Tank', render: (t) => h('span', { class: 'strong' }, t.code) },
        { key: 'productId', label: 'Product', render: (t) => fuelChip(productById(t.productId)) },
        { key: 'capacity', label: 'Capacity', align: 'right', render: (t) => litres(t.capacity) },
        { key: 'stock', label: 'Book stock', align: 'right', sort: tankStock, render: (t) => litres(tankStock(t)) },
        { key: 'fill', label: 'Fill', sortable: false, render: (t) => { const p = (tankStock(t) / t.capacity) * 100; return h('div', { class: 'row minw-lg' }, h('div', { class: 'grow' }, progress(p, p < t.lowPct ? 'var(--danger)' : fuelColor(db.get('products', t.productId)))), h('span', { class: 'xs num' }, pct(p, 0))); } },
        { key: 'ullage', label: 'Ullage', align: 'right', render: (t) => litres(t.capacity * (t.safeFillPct / 100) - tankStock(t)) },
        { key: 'cover', label: 'Days of cover', align: 'right', sort: (t) => daysOfCover(t), render: (t) => { const c = daysOfCover(t); return c === null ? '—' : h('span', { class: c < 2 ? 'neg strong' : '' }, c.toFixed(1)); } },
        { key: 'dip', label: 'Last dip', render: (t) => (lastDip(t.id) ? dateTime(lastDip(t.id).at) : '—') },
      ],
    }) }));
}

function dipsTab() {
  const rows = db.all('dips').slice().sort((a, b) => b.at.localeCompare(a.at));
  return card({ flush: true, body: table({
    rows, footer: false, pageSize: 20,
    columns: [
      { key: 'at', label: 'Time', render: (d) => dateTime(d.at) },
      { key: 'tankId', label: 'Tank', render: (d) => tankCode(d.tankId) },
      { key: 'product', label: 'Product', render: (d) => fuelChip(productById(db.get('tanks', d.tankId)?.productId)) },
      { key: 'dipMm', label: 'Dip (mm)', align: 'right', render: (d) => int(d.dipMm) },
      { key: 'litres', label: 'Volume', align: 'right', render: (d) => litres(d.litres) },
      { key: 'waterMm', label: 'Water (mm)', align: 'right', render: (d) => (d.waterMm > 5 ? badge(`${d.waterMm}`, 'warning') : String(d.waterMm || 0)) },
      { key: 'by', label: 'Recorded by', render: (d) => userName(d.by) },
    ],
  }) });
}

function deliveriesTab() {
  const rows = db.all('fuelReceipts').slice().sort((a, b) => b.at.localeCompare(a.at));
  return card({ flush: true, body: table({
    rows, pageSize: 20,
    columns: [
      { key: 'number', label: 'Receipt', render: (r) => h('span', { class: 'strong' }, r.number) },
      { key: 'at', label: 'Time', render: (r) => dateTime(r.at) },
      { key: 'tankId', label: 'Tank', render: (r) => h('span', {}, tankCode(r.tankId), ' ', fuelChip(productById(db.get('tanks', r.tankId)?.productId))) },
      { key: 'supplierId', label: 'Supplier', render: (r) => supplierName(r.supplierId) },
      { key: 'invoiceNo', label: 'Invoice / tanker', render: (r) => `${r.invoiceNo}, ${r.tankerNo}` },
      { key: 'invoicedLitres', label: 'Invoiced', align: 'right', render: (r) => litres(r.invoicedLitres), total: (x) => litres(sum(x, (r) => r.invoicedLitres)) },
      { key: 'receivedLitres', label: 'Received', align: 'right', render: (r) => litres(r.receivedLitres), total: (x) => litres(sum(x, (r) => r.receivedLitres)) },
      { key: 'shortage', label: 'Shortage', align: 'right', render: shortageBadge, total: (x) => litres(sum(x, (r) => r.shortage)) },
      { key: 'value', label: 'Value', align: 'right', sort: (r) => r.invoicedLitres * r.costPerLitre, render: (r) => money(r.invoicedLitres * r.costPerLitre), total: (x) => money(sum(x, (r) => r.invoicedLitres * r.costPerLitre)) },
    ],
  }) });
}

function reconTab(state, redraw) {
  const rows = activeTanks().map((t) => reconciliation(t.id, state.date));
  const picker = h('input', { class: 'input w-auto', type: 'date', value: state.date, max: today(), 'aria-label': 'Reconciliation date', onChange: (e) => { state.date = e.target.value; redraw(); } });
  return card({
    title: `Daily reconciliation, ${fmtDate(state.date)}`, sub: `Book = opening dip + receipts − meter sales. Tolerance ±${db.settings().varianceTolerancePct}% of sales.`, actions: [picker], flush: true,
    body: table({
      rows, footer: false, onRowClick: (r) => navigate(`/tanks/${r.tankId}`),
      columns: [
        { key: 'tankId', label: 'Tank', render: (r) => h('span', { class: 'row' }, h('b', tankCode(r.tankId)), fuelChip(productById(db.get('tanks', r.tankId)?.productId))) },
        { key: 'opening', label: 'Opening dip', align: 'right', render: (r) => (r.opening === null ? '—' : litres(r.opening)) },
        { key: 'receipts', label: 'Receipts', align: 'right', render: (r) => litres(r.receipts) },
        { key: 'sales', label: 'Meter sales', align: 'right', render: (r) => litres(r.sales) },
        { key: 'book', label: 'Book closing', align: 'right', render: (r) => (r.book === null ? '—' : litres(r.book)) },
        { key: 'closing', label: 'Physical dip', align: 'right', render: (r) => (r.closing === null ? '—' : litres(r.closing)) },
        { key: 'variance', label: 'Variance', align: 'right', render: (r) => (r.variance === null ? '—' : h('span', { class: r.variance < 0 ? 'neg' : 'pos' }, litres(r.variance))) },
        { key: 'pct', label: '%', align: 'right', render: (r) => (r.pct === null ? '—' : pct(r.pct, 2)) },
        { key: 'status', label: 'Status', render: reconBadge },
      ],
    }),
  });
}

export function render(el) {
  const state = { tab: 'tanks', date: addDays(today(), -1) };
  const tabsHost = h('div');
  const body = h('div');
  const redraw = () => {
    tabsHost.replaceChildren(tabs({ items: [{ key: 'tanks', label: 'Tanks' }, { key: 'recon', label: 'Reconciliation' }, { key: 'dips', label: 'Dip readings' }, { key: 'deliveries', label: 'Deliveries' }], active: state.tab, onChange: (k) => { state.tab = k; redraw(); } }));
    body.replaceChildren({ tanks: tanksTab, dips: dipsTab, deliveries: deliveriesTab, recon: () => reconTab(state, redraw) }[state.tab]());
  };
  el.append(
    pageHeader({
      title: 'Tanks & wet stock', desc: 'Physical dips vs book stock, fuel deliveries and daily variance control.',
      actions: [
        can('tanks.dip') && button({ label: 'Record dip', icon: 'droplet', onClick: () => openDipDrawer(refresh) }),
        can('tanks.receive') && button({ label: 'Receive fuel', icon: 'truck', variant: 'primary', onClick: () => openReceiptDrawer(refresh) }),
      ],
    }),
    tabsHost, body);
  redraw();
}
