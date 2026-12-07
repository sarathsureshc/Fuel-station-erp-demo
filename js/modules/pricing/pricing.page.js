// Fuel pricing: current price cards, margin per litre, price history and change dialog.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money, dateTime, pct } from '../../core/format.js';
import { refresh } from '../../core/router.js';
import { pageHeader, card, button, fuelColor, fuelChip, badge } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { fuels, priceAt, userName, productById } from '../../services/station.js';
import { round2 } from '../../services/calc.js';

const history = () => db.all('prices').slice().sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
const previousPrice = (p) => history().find((x) => x.productId === p.productId && x.effectiveFrom < p.effectiveFrom)?.price;

function priceCard(p) {
  const price = priceAt(p.id);
  const margin = round2(price - p.cost);
  const last = history().find((x) => x.productId === p.id);
  return h('div', { class: 'card price-card', style: { '--c': fuelColor(p) } },
    h('div', { class: 'row between' }, fuelChip(productById(p.id)), badge(p.code)),
    h('div', { class: 'price' }, `${money(price)}`, h('span', { class: 'small muted' }, ' / L')),
    h('div', { class: 'row between small' }, h('span', { class: 'muted' }, 'Average cost (WAC)'), h('span', { class: 'strong num' }, money(p.cost))),
    h('div', { class: 'row between small' }, h('span', { class: 'muted' }, 'Margin per litre'), h('span', { class: ['strong num', margin < 0 ? 'neg' : 'pos'] }, `${money(margin)}, ${pct((margin / price) * 100)}`)),
    h('div', { class: 'xs muted' }, last ? `Last change ${dateTime(last.effectiveFrom)}` : ''),
    can('pricing.edit') && button({ label: 'Change price', icon: 'edit', size: 'sm', onClick: () => changePrice(p) }));
}

function changePrice(p) {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  const f = form({
    fields: [
      { key: 'price', label: 'New price per litre', type: 'money', min: 0.01, required: true },
      { key: 'effectiveFrom', label: 'Effective from', type: 'datetime-local', required: true },
      { key: 'note', label: 'Reason / note', span: 2 },
    ],
    values: { price: priceAt(p.id), effectiveFrom: now.toISOString().slice(0, 16), note: 'Supplier price revision' },
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    db.insert('prices', { productId: p.id, price: round2(v.price), effectiveFrom: new Date(v.effectiveFrom).toISOString(), changedBy: db.meta().session, note: v.note });
    db.update('products', p.id, { price: round2(v.price) });
    toast(`${p.name} price set to ${money(v.price)} — applies from the next shift opened`);
    drawer.close();
    refresh();
  };
  const drawer = openDrawer({
    title: `Change price, ${p.name}`, sub: 'Open shifts keep their locked price. The new price applies to shifts opened after the effective time.',
    body: f.el, actions: [button({ label: 'Cancel', onClick: () => drawer.close() }), button({ label: 'Save price', variant: 'primary', icon: 'check', onClick: save })],
  });
}

export function render(el) {
  el.append(
    pageHeader({ title: 'Fuel pricing', desc: 'Pump prices, average cost and margin. Prices are locked per shift for consistent meter settlement.' }),
    h('div', { class: 'grid c3' }, fuels().map(priceCard)),
    card({
      title: 'Price history', flush: true,
      body: table({
        rows: history(), sortKey: 'effectiveFrom', pageSize: 15,
        columns: [
          { key: 'effectiveFrom', label: 'Effective from', render: (r) => dateTime(r.effectiveFrom) },
          { key: 'productId', label: 'Fuel', render: (r) => fuelChip(productById(r.productId)) },
          { key: 'old', label: 'Previous', align: 'right', render: (r) => (previousPrice(r) ? money(previousPrice(r)) : '—') },
          { key: 'price', label: 'New price', align: 'right', render: (r) => h('span', { class: 'strong' }, money(r.price)) },
          { key: 'change', label: 'Change', align: 'right', render: (r) => { const o = previousPrice(r); if (!o) return '—'; const d = round2(r.price - o); return h('span', { class: d < 0 ? 'neg' : 'pos' }, `${d > 0 ? '+' : ''}${money(d)}`); } },
          { key: 'changedBy', label: 'Changed by', render: (r) => userName(r.changedBy) },
          { key: 'note', label: 'Note' },
        ],
      }),
    }),
  );
}
