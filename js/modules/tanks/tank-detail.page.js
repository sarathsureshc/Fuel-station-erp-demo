// Tank detail: gauge, key stats, 30-day variance chart, reconciliation, dips, deliveries, calibration.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { litres, dateTime, pct, date as fmtDate, int } from '../../core/format.js';
import { today, addDays, dateRange } from '../../core/time.js';
import { refresh } from '../../core/router.js';
import { pageHeader, card, button, tabs, statList, emptyState } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { tankGauge } from '../../components/widgets.js';
import { productName, supplierName } from '../../services/station.js';
import { tankStock, daysOfCover, avgDailySales, lastDip, reconciliation } from '../../services/tank.js';
import { openDipDrawer, openReceiptDrawer } from './tank-forms.js';
import { varianceChart } from './variance-chart.js';
import { shortageBadge, reconBadge } from './tanks.page.js';

const reconColumns = [
  { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) },
  { key: 'opening', label: 'Opening', align: 'right', render: (r) => (r.opening === null ? '—' : litres(r.opening)) },
  { key: 'receipts', label: 'Receipts', align: 'right', render: (r) => litres(r.receipts), total: (x) => litres(sum(x, (r) => r.receipts)) },
  { key: 'sales', label: 'Sales', align: 'right', render: (r) => litres(r.sales), total: (x) => litres(sum(x, (r) => r.sales)) },
  { key: 'book', label: 'Book', align: 'right', render: (r) => (r.book === null ? '—' : litres(r.book)) },
  { key: 'closing', label: 'Dip', align: 'right', render: (r) => (r.closing === null ? '—' : litres(r.closing)) },
  { key: 'variance', label: 'Variance', align: 'right', render: (r) => (r.variance === null ? '—' : h('span', { class: r.variance < 0 ? 'neg' : 'pos' }, litres(r.variance))), total: (x) => litres(sum(x, (r) => r.variance || 0)) },
  { key: 'pct', label: '%', align: 'right', render: (r) => (r.pct === null ? '—' : pct(r.pct, 2)) },
  { key: 'status', label: 'Status', render: reconBadge },
];

function sections(tank, recon) {
  return {
    recon: () => table({ rows: recon.slice().reverse(), columns: reconColumns, pageSize: 15 }),
    dips: () => table({ rows: db.filter('dips', (d) => d.tankId === tank.id).sort((a, b) => b.at.localeCompare(a.at)), footer: false, columns: [
      { key: 'at', label: 'Time', render: (d) => dateTime(d.at) }, { key: 'dipMm', label: 'Dip (mm)', align: 'right', render: (d) => int(d.dipMm) },
      { key: 'litres', label: 'Volume', align: 'right', render: (d) => litres(d.litres) }, { key: 'waterMm', label: 'Water (mm)', align: 'right' },
    ] }),
    receipts: () => table({ rows: db.filter('fuelReceipts', (r) => r.tankId === tank.id).sort((a, b) => b.at.localeCompare(a.at)), columns: [
      { key: 'number', label: 'Receipt' }, { key: 'at', label: 'Time', render: (r) => dateTime(r.at) }, { key: 'supplierId', label: 'Supplier', render: (r) => supplierName(r.supplierId) },
      { key: 'invoicedLitres', label: 'Invoiced', align: 'right', render: (r) => litres(r.invoicedLitres) },
      { key: 'receivedLitres', label: 'Received', align: 'right', render: (r) => litres(r.receivedLitres), total: (x) => litres(sum(x, (r) => r.receivedLitres)) },
      { key: 'shortage', label: 'Shortage', align: 'right', render: shortageBadge },
    ] }),
    calibration: () => table({ rows: tank.calibration, footer: false, pageSize: 25, sortKey: 'mm', sortDir: 'asc', columns: [
      { key: 'mm', label: 'Dip (mm)', align: 'right', render: (c) => int(c.mm) }, { key: 'litres', label: 'Volume', align: 'right', render: (c) => litres(c.litres) },
      { key: 'pctFull', label: '% full', align: 'right', sortable: false, render: (c) => pct((c.litres / tank.capacity) * 100, 1) },
    ] }),
  };
}

export function render(el, { id }) {
  const tank = db.get('tanks', id);
  if (!tank) { el.append(emptyState({ title: 'Tank not found' })); return; }
  const stock = tankStock(tank);
  const tol = db.settings().varianceTolerancePct ?? 0.5;
  const recon = dateRange(addDays(today(), -30), addDays(today(), -1)).map((d) => reconciliation(tank.id, d));
  const cover = daysOfCover(tank);
  const dip = lastDip(tank.id);
  const lastRec = db.filter('fuelReceipts', (r) => r.tankId === tank.id).sort((a, b) => b.at.localeCompare(a.at))[0];
  const state = { tab: 'recon' };
  const tabHost = h('div');
  const body = h('div');
  const parts = sections(tank, recon);
  const draw = () => {
    tabHost.replaceChildren(tabs({ items: [{ key: 'recon', label: 'Reconciliation' }, { key: 'dips', label: 'Dips' }, { key: 'receipts', label: 'Deliveries' }, { key: 'calibration', label: 'Calibration chart' }], active: state.tab, onChange: (k) => { state.tab = k; draw(); } }));
    body.replaceChildren(parts[state.tab]());
  };
  const totalVar = sum(recon, (r) => r.variance || 0);
  el.append(
    pageHeader({
      crumbs: h('a', { href: '#/tanks' }, '← Tanks'), title: `Tank ${tank.code} · ${productName(tank.productId)}`,
      desc: `${litres(tank.capacity)} horizontal cylinder · ${tank.diameterMm || '—'} mm diameter`,
      actions: [
        can('tanks.dip') && button({ label: 'Record dip', icon: 'droplet', onClick: () => openDipDrawer(refresh, tank.id) }),
        can('tanks.receive') && button({ label: 'Receive fuel', icon: 'truck', variant: 'primary', onClick: () => openReceiptDrawer(refresh, tank.id) }),
      ],
    }),
    h('div', { class: 'grid c2' },
      card({ title: 'Current level', body: h('div', { class: 'row wrap', style: { gap: '24px', alignItems: 'flex-start' } },
        tankGauge({ tank, stock }),
        h('div', { class: 'grow' }, statList([
          { label: 'Book stock', value: litres(stock), total: true },
          { label: 'Ullage to safe fill', value: litres(tank.capacity * (tank.safeFillPct / 100) - stock) },
          { label: 'Avg daily sales (7d)', value: litres(avgDailySales(tank.id)) },
          { label: 'Days of cover', value: cover === null ? '—' : cover.toFixed(1), tone: cover !== null && cover < 2 ? 'neg' : '' },
          { label: 'Last dip', value: dip ? `${litres(dip.litres)} · ${dateTime(dip.at)}` : '—' },
          { label: 'Last delivery', value: lastRec ? `${litres(lastRec.receivedLitres)} · ${fmtDate(lastRec.date)}` : '—' },
          { label: '30-day net variance', value: litres(totalVar), tone: totalVar < 0 ? 'neg' : 'pos' },
        ]))) }),
      card({ title: 'Daily variance — last 30 days', sub: `Shaded band = ±${tol}% tolerance · red bars need investigation`, body: varianceChart(recon.map((r) => ({ date: r.date, pct: r.pct })), tol) })),
    card({ flush: true, body: [h('div', { style: { padding: '0 16px' } }, tabHost), body] }),
  );
  draw();
}
