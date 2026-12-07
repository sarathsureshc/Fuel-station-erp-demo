// POS shop tab: searchable product grid with categories (left) and cart + payment (right).
import { h, icon } from '../../core/dom.js';
import { money } from '../../core/format.js';
import { round2, taxIncluded } from '../../services/calc.js';
import { shopProducts } from '../../services/station.js';
import { emptyState, statList, button } from '../../components/ui.js';
import { toast } from '../../components/overlay.js';
import { paymentBlock, charge } from './pos-payment.js';

const subtotal = (cart) => round2(cart.reduce((a, l) => a + l.qty * l.product.price, 0));

export function shopGrid(state, redraw) {
  const products = shopProducts();
  const cats = ['All', ...new Set(products.map((p) => p.category))];
  const grid = h('div', { class: 'tiles' });
  const drawGrid = () => grid.replaceChildren(...products
    .filter((p) => (state.category === 'All' || p.category === state.category) && p.name.toLowerCase().includes(state.search.toLowerCase()))
    .map((p) => h('button', {
      class: 'tile', type: 'button', disabled: p.stockQty <= 0, style: { '--c': p.kind === 'lube' ? 'var(--fuel-other)' : 'var(--series-3)' },
      onClick: () => { addToCart(state, p); redraw(); },
    }, h('span', { class: 't-sub' }, p.category), h('span', { class: 't-title' }, p.name),
    h('span', { class: ['t-sub', p.stockQty <= p.reorderLevel && 'neg'] }, `${p.stockQty} in stock`), h('span', { class: 't-price' }, money(p.price)))));
  drawGrid();
  return h('div', { class: 'stack' },
    h('div', { class: 'row wrap' },
      h('div', { class: 'search grow' }, icon('search', 16), h('input', { class: 'input', type: 'search', placeholder: 'Search products…', value: state.search, 'aria-label': 'Search products', onInput: (e) => { state.search = e.target.value; drawGrid(); } })),
      h('div', { class: 'chips' }, cats.map((c) => h('button', { class: ['chip', state.category === c && 'active'], type: 'button', onClick: () => { state.category = c; redraw(); } }, c)))),
    grid);
}

function addToCart(state, product) {
  const line = state.cart.find((l) => l.product.id === product.id);
  if (line && line.qty >= product.stockQty) return toast('No more stock available', 'warning');
  if (line) line.qty += 1;
  else state.cart.push({ product, qty: 1 });
}

function cartLine(state, line, redraw) {
  const step = (d) => { line.qty += d; if (line.qty <= 0) state.cart.splice(state.cart.indexOf(line), 1); redraw(); };
  return h('div', { class: 'cart-line' },
    h('div', { class: 'grow' }, h('div', { class: 'small strong ellipsis' }, line.product.name), h('div', { class: 'xs muted' }, money(line.product.price))),
    h('div', { class: 'qty' }, h('button', { type: 'button', 'aria-label': 'Decrease', onClick: () => step(-1) }, '−'), h('span', line.qty), h('button', { type: 'button', 'aria-label': 'Increase', onClick: () => step(line.qty < line.product.stockQty ? 1 : 0) }, '+')),
    h('div', { class: 'num strong', style: { width: '80px' } }, money(line.qty * line.product.price)));
}

export function shopPanel(shift, state, attendantId, redraw) {
  if (!state.cart.length) return emptyState({ icon: 'cart', title: 'Cart is empty', text: 'Tap products to add them to the sale.' });
  const sub = subtotal(state.cart);
  const discount = Math.min(Number(state.discount) || 0, sub);
  const total = round2(sub - discount);
  const tax = round2(state.cart.reduce((a, l) => a + taxIncluded(l.qty * l.product.price, l.product.taxRate), 0) * (sub ? total / sub : 0));
  const doCharge = () => {
    const share = sub ? discount / sub : 0;
    const lines = state.cart.map((l) => ({ productId: l.product.id, qty: l.qty, price: l.product.price, discount: round2(l.qty * l.product.price * share), taxRate: l.product.taxRate, cost: l.product.cost }));
    const fix = round2(total - lines.reduce((a, l) => a + round2(l.qty * l.price - l.discount), 0));
    lines[0].discount = round2(lines[0].discount - fix);
    charge({ state, sale: { type: 'shop', shiftId: shift.id, attendantId, lines }, onDone: () => { state.cart = []; state.discount = 0; state.split = false; state.splits = {}; state.method = 'cash'; redraw(); } });
  };
  return h('div', { class: 'stack' },
    h('div', {}, state.cart.map((l) => cartLine(state, l, redraw))),
    h('div', { class: 'row' }, h('span', { class: 'grow small muted' }, 'Discount'),
      h('input', { class: 'input num', type: 'number', min: 0, step: 'any', style: { width: '120px' }, value: state.discount || '', 'aria-label': 'Discount amount', onChange: (e) => { state.discount = e.target.value; redraw(); } })),
    statList([{ label: 'Subtotal', value: money(sub) }, discount && { label: 'Discount', value: `−${money(discount)}`, tone: 'neg' }, { label: 'Tax included', value: money(tax) }, { label: 'Total', value: money(total), total: true }]),
    paymentBlock(state, { allowSplit: true, onChange: (full) => (full ? redraw() : null) }),
    button({ label: `Charge ${money(total)}`, variant: 'primary', size: 'lg', icon: 'check', cls: 'pos-charge', onClick: doCharge }));
}
