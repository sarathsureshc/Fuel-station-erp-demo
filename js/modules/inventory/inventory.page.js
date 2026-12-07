// Shop & lubricant inventory: stock levels, valuation, movements ledger and stock adjustments.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh, navigate } from '../../core/router.js';
import { money, dateTime, int, pct } from '../../core/format.js';
import { pageHeader, kpi, card, button, badge, progress } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { form } from '../../components/form.js';
import { filterBar } from '../../components/widgets.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { donutChart } from '../../components/chart.js';
import { urlTabs } from '../../components/page-tabs.js';
import { shopProducts, productName } from '../../services/station.js';
import { moveStock } from '../../services/sales.js';
import { round2, groupBy, sumBy } from '../../services/calc.js';

const MOVE_TONE = { purchase: 'success', sale: 'info', adjust: 'primary', damage: 'danger', return: 'accent' };
const value = (p) => round2((p.stockQty || 0) * (p.cost || 0));
const margin = (p) => (p.price ? round2(((p.price / 1.1 - p.cost) / (p.price / 1.1)) * 100) : 0);

function openAdjust(product) {
  const f = form({
    values: { productId: product?.id, mode: 'count', qty: product?.stockQty },
    fields: [
      { key: 'productId', label: 'Product', type: 'select', required: true, span: 2, options: () => shopProducts().map((p) => ({ value: p.id, label: `${p.name} · in stock ${p.stockQty}` })) },
      { key: 'mode', label: 'Adjustment type', type: 'select', required: true, options: [{ value: 'count', label: 'Physical count (set quantity)' }, { value: 'damage', label: 'Damaged / expired (remove)' }, { value: 'adjust', label: 'Correction (+/−)' }] },
      { key: 'qty', label: 'Quantity', type: 'number', required: true, hint: 'Count: counted qty · Damage: qty removed · Correction: +/− change' },
      { key: 'note', label: 'Reason', required: true, span: 2, placeholder: 'e.g. Month-end stock count' },
    ],
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    const p = db.get('products', v.productId);
    const delta = v.mode === 'count' ? v.qty - p.stockQty : v.mode === 'damage' ? -Math.abs(v.qty) : v.qty;
    if (!delta) return toast('No change in quantity', 'info');
    moveStock(p.id, delta, v.mode === 'damage' ? 'damage' : 'adjust', '', new Date().toISOString(), v.note);
    toast(`${p.name}: ${delta > 0 ? '+' : ''}${delta} recorded`);
    d.close();
    refresh();
  };
  const d = openDrawer({ title: 'Stock adjustment', sub: 'Every change is kept in the movements ledger', body: f.el, actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Save adjustment', variant: 'primary', icon: 'check', onClick: save })] });
}

function stockView() {
  const editable = can('inventory.edit');
  const state = { q: '', category: '' };
  const host = h('div');
  const draw = () => host.replaceChildren(table({
    rows: shopProducts().filter((p) => (!state.category || p.category === state.category) && (!state.q || `${p.name} ${p.code}`.toLowerCase().includes(state.q.toLowerCase())))
      .map((p) => ({ ...p, value: value(p), margin: margin(p), low: p.stockQty <= p.reorderLevel })),
    sortKey: 'value', onRowClick: editable ? (p) => openAdjust(p) : null,
    columns: [
      { key: 'name', label: 'Product', render: (r) => h('div', {}, h('div', { class: 'strong' }, r.name), h('div', { class: 'xs muted' }, `${r.code} · ${r.category}`)) },
      { key: 'stockQty', label: 'In stock', align: 'right', render: (r) => h('span', { class: ['strong', r.low && 'neg'] }, `${int(r.stockQty)} ${r.unit}`) },
      { key: 'level', label: 'Level', width: '140px', sort: (r) => r.stockQty / (r.reorderLevel || 1), render: (r) => progress(Math.min(100, (r.stockQty / (r.reorderLevel * 3 || 1)) * 100), r.low ? 'var(--danger)' : 'var(--success)') },
      { key: 'reorderLevel', label: 'Reorder at', align: 'right', render: (r) => int(r.reorderLevel) },
      { key: 'cost', label: 'Cost (WAC)', align: 'right', render: (r) => money(r.cost) },
      { key: 'price', label: 'Price', align: 'right', render: (r) => money(r.price) },
      { key: 'margin', label: 'Margin', align: 'right', render: (r) => pct(r.margin) },
      { key: 'value', label: 'Stock value', align: 'right', render: (r) => money(r.value), total: (all) => money(sum(all, (r) => r.value)) },
      { key: 'low', label: 'Status', sort: (r) => (r.low ? 1 : 0), render: (r) => (r.low ? badge('Reorder', 'danger') : badge('OK', 'success')) },
    ],
  }));
  draw();
  const cats = [...new Set(shopProducts().map((p) => p.category))];
  return card({
    title: 'Stock on hand', sub: editable ? 'Click a product to adjust or count stock' : '', flush: true,
    body: [filterBar({ search: 'Search products…', filters: [{ key: 'category', label: 'Categories', options: cats }], onChange: (v) => { Object.assign(state, v); draw(); } }), host],
  });
}

function movesView() {
  const state = { productId: '', type: '' };
  const host = h('div');
  const draw = () => host.replaceChildren(table({
    rows: db.filter('stockMoves', (m) => (!state.productId || m.productId === state.productId) && (!state.type || m.type === state.type)).map((m) => ({ ...m, product: productName(m.productId), value: m.qty * (m.cost || 0) })),
    sortKey: 'date', pageSize: 30,
    columns: [
      { key: 'date', label: 'Date', render: (r) => dateTime(r.date) },
      { key: 'product', label: 'Product' },
      { key: 'type', label: 'Type', render: (r) => badge(r.type, MOVE_TONE[r.type]) },
      { key: 'note', label: 'Reference / reason' },
      { key: 'qty', label: 'Qty', align: 'right', render: (r) => h('span', { class: r.qty < 0 ? 'neg' : 'up' }, `${r.qty > 0 ? '+' : ''}${int(r.qty)}`) },
      { key: 'value', label: 'Value', align: 'right', render: (r) => money(r.value) },
    ],
  }));
  draw();
  return card({
    title: 'Stock movements', sub: 'Purchases, daily POS sales, adjustments, damages and returns', flush: true,
    body: [filterBar({
      filters: [
        { key: 'productId', label: 'Products', options: shopProducts().map((p) => ({ value: p.id, label: p.name })) },
        { key: 'type', label: 'Types', options: Object.keys(MOVE_TONE) },
      ],
      onChange: (v) => { Object.assign(state, v); draw(); },
    }), host],
  });
}

function summary() {
  const products = shopProducts();
  const byCat = Object.entries(groupBy(products, (p) => p.category)).map(([label, rows], i) => ({ label, value: sumBy(rows, value), color: ['var(--primary)', 'var(--accent)', 'var(--series-3)', 'var(--series-4)'][i % 4] }));
  const low = products.filter((p) => p.stockQty <= p.reorderLevel);
  return h('div', { class: 'grid c2-1' },
    h('div', { class: 'grid kpis', style: { alignContent: 'start' } },
      kpi({ label: 'Stock value (at cost)', value: money(sumBy(products, value)), icon: 'box', hint: `${products.length} active products` }),
      kpi({ label: 'Below reorder level', value: String(low.length), icon: 'alert', tone: low.length ? 'danger' : 'success', hint: low.map((p) => p.name.split(' ·')[0]).join(', ') || 'All good' }),
      kpi({ label: 'Retail value', value: money(sumBy(products, (p) => p.stockQty * p.price)), icon: 'tag', tone: 'success' }),
      kpi({ label: 'Avg. margin', value: pct(sumBy(products, margin) / (products.length || 1)), icon: 'trending', tone: 'accent' })),
    card({ title: 'Value by category', body: donutChart({ items: byCat, fmt: (v) => money(v, { compact: true }), center: { value: money(sumBy(byCat, (c) => c.value), { compact: true }), label: 'at cost' } }) }));
}

export function render(el, _params, query) {
  const tab = query.tab || 'stock';
  el.append(
    pageHeader({
      title: 'Shop Inventory', desc: 'Lubricants, car care and convenience store stock.',
      actions: [
        can('purchases.view') && button({ label: 'Purchase orders', icon: 'cart', onClick: () => navigate('/purchases') }),
        can('inventory.edit') && button({ label: 'Adjust stock', icon: 'sliders', variant: 'primary', onClick: () => openAdjust(null) }),
      ],
    }),
    summary(),
    urlTabs({ base: '/inventory', active: tab, items: [{ key: 'stock', label: 'Stock on hand' }, { key: 'moves', label: 'Movements' }] }),
    tab === 'moves' ? movesView() : stockView(),
  );
}
