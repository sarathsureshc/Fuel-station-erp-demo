// Purchase order drawer: supplier + editable product lines with live total; and a read-only PO view.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, date, int } from '../../core/format.js';
import { button, statusBadge, statList } from '../../components/ui.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { shopProducts, productName, supplierName } from '../../services/station.js';
import { createPO, poTotal } from '../../services/purchase.js';
import { round2 } from '../../services/calc.js';
import { today } from '../../core/time.js';

function lineEditor(lines, onChange) {
  const body = h('tbody');
  const totalEl = h('div', { class: 'big-total', style: { fontSize: '22px' } });
  const products = shopProducts();
  const draw = () => {
    body.replaceChildren(...lines.map((l, i) => h('tr',
      h('td', h('select', { class: 'select', 'aria-label': 'Product', onChange: (e) => { l.productId = e.target.value; l.cost = db.get('products', l.productId)?.cost || 0; draw(); } },
        products.map((p) => h('option', { value: p.id, selected: p.id === l.productId }, `${p.name} (stock ${p.stockQty})`)))),
      h('td', { style: { width: '90px' } }, h('input', { class: 'input num', type: 'number', min: 1, value: l.qty, 'aria-label': 'Quantity', onInput: (e) => { l.qty = Number(e.target.value); paint(); } })),
      h('td', { style: { width: '110px' } }, h('input', { class: 'input num', type: 'number', step: '0.01', min: 0, value: l.cost, 'aria-label': 'Unit cost', onInput: (e) => { l.cost = Number(e.target.value); paint(); } })),
      h('td', { class: 'num', style: { width: '100px' } }, money(l.qty * l.cost)),
      h('td', { style: { width: '40px' } }, button({ icon: 'trash', variant: 'ghost', size: 'sm', title: 'Remove line', onClick: () => { lines.splice(i, 1); draw(); } })))));
    paint();
  };
  const paint = () => {
    totalEl.textContent = money(round2(lines.reduce((a, l) => a + (l.qty || 0) * (l.cost || 0), 0)));
    [...body.rows].forEach((tr, i) => { tr.cells[3].textContent = money((lines[i].qty || 0) * (lines[i].cost || 0)); });
    onChange?.();
  };
  const add = () => {
    const low = products.find((p) => p.stockQty <= p.reorderLevel && !lines.some((l) => l.productId === p.id)) || products[0];
    lines.push({ productId: low.id, qty: Math.max(6, low.reorderLevel * 2 - low.stockQty), cost: low.cost });
    draw();
  };
  draw();
  return h('div', { class: 'stack tight' },
    h('table', { class: 'line-editor' }, h('thead', h('tr', h('th', 'Product'), h('th', { class: 'num' }, 'Qty'), h('th', { class: 'num' }, 'Unit cost'), h('th', { class: 'num' }, 'Line total'), h('th', ''))), body),
    h('div', { class: 'row between' }, button({ label: 'Add line', icon: 'plus', size: 'sm', onClick: add }), h('div', { style: { textAlign: 'right' } }, h('div', { class: 'xs muted' }, 'Order total'), totalEl)));
}

export function openPODrawer(onSaved) {
  const products = shopProducts();
  const lines = products.filter((p) => p.stockQty <= p.reorderLevel)
    .map((p) => ({ productId: p.id, qty: Math.max(6, p.reorderLevel * 2 - p.stockQty), cost: p.cost }));
  if (!lines.length) lines.push({ productId: products[0].id, qty: 12, cost: products[0].cost });
  const f = form({
    values: { supplierId: db.all('suppliers')[2]?.id, date: today(), status: 'sent' },
    fields: [
      { key: 'supplierId', label: 'Supplier', type: 'select', ref: 'suppliers', required: true },
      { key: 'date', label: 'Order date', type: 'date', required: true },
      { key: 'expectedDate', label: 'Expected delivery', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'draft', label: 'Draft' }, { value: 'sent', label: 'Sent to supplier' }] },
    ],
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    try {
      const po = createPO({ ...v, lines: lines.filter((l) => l.qty > 0) });
      toast(`${po.number} created`);
      d.close();
      onSaved?.();
    } catch (err) { toast(err.message, 'danger'); }
  };
  const d = openDrawer({
    title: 'New purchase order', sub: 'Items below reorder level are pre-filled', wide: true,
    body: h('div', { class: 'stack' }, f.el, h('h3', 'Order lines'), lineEditor(lines)),
    actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Save order', variant: 'primary', icon: 'check', onClick: save })],
  });
}

export function openPOView(po, actions = []) {
  const d = openDrawer({
    title: po.number, sub: `${supplierName(po.supplierId)} · ${date(po.date)}`, wide: true,
    body: h('div', { class: 'stack' },
      statList([{ label: 'Status', value: statusBadge(po.status) }, { label: 'Expected', value: date(po.expectedDate) }, po.receivedAt && { label: 'Received', value: date(po.receivedAt) }, { label: 'Total', value: money(poTotal(po)), total: true }]),
      h('table', { class: 'table' }, h('thead', h('tr', h('th', 'Product'), h('th', { class: 'num' }, 'Ordered'), h('th', { class: 'num' }, 'Received'), h('th', { class: 'num' }, 'Cost'), h('th', { class: 'num' }, 'Total'))),
        h('tbody', po.lines.map((l) => h('tr', h('td', productName(l.productId)), h('td', { class: 'num' }, int(l.qty)), h('td', { class: 'num' }, int(l.receivedQty || 0)), h('td', { class: 'num' }, money(l.cost)), h('td', { class: 'num' }, money(l.qty * l.cost))))))),
    actions: [button({ label: 'Close', onClick: () => d.close() }), ...actions.map((a) => button({ ...a, onClick: () => { d.close(); a.onClick(); } }))],
  });
}
