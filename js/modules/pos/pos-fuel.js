// POS fuel tab: nozzle tiles (left) and amount ↔ litres entry with payment (right).
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, dec, litres as fmtLitres } from '../../core/format.js';
import { round2, round3 } from '../../services/calc.js';
import { nozzleLabel, productOfNozzle, employeeName } from '../../services/station.js';
import { button, emptyState, fuelColor, seg } from '../../components/ui.js';
import { paymentBlock, charge } from './pos-payment.js';

const QUICK = { amount: [10, 20, 50, 100], litres: [10, 20, 40, 60] };

export function fuelTiles(shift, state, redraw) {
  return h('div', { class: 'tiles' }, shift.readings.map((r) => {
    const n = db.get('nozzles', r.nozzleId);
    const p = productOfNozzle(n);
    const price = shift.prices.find((x) => x.productId === p.id)?.price;
    return h('button', {
      class: ['tile', state.nozzleId === n.id && 'selected'], style: { '--c': fuelColor(p) }, type: 'button',
      onClick: () => { state.nozzleId = n.id; redraw(); },
    },
    h('span', { class: 't-sub' }, nozzleLabel(n)),
    h('span', { class: 't-title' }, p.name),
    h('span', { class: 't-sub' }, employeeName(r.attendantId)),
    h('span', { class: 't-price' }, `${money(price)}/L`));
  }));
}

function calc(state, price) {
  const v = Number(state.value) || 0;
  const qty = state.mode === 'amount' ? round3(v / price) : round3(v);
  return { qty, amount: round2(qty * price) };
}

export function fuelPanel(shift, state, redraw) {
  const reading = shift.readings.find((r) => r.nozzleId === state.nozzleId);
  if (!reading) return emptyState({ icon: 'fuel', title: 'Select a nozzle', text: 'Tap the nozzle the customer is filling from.' });
  const n = db.get('nozzles', reading.nozzleId);
  const p = productOfNozzle(n);
  const price = shift.prices.find((x) => x.productId === p.id)?.price;
  const result = h('div', { class: 'muted' });
  const totalEl = h('div', { class: 'big-total' });
  const chargeBtn = button({ label: 'Charge', variant: 'primary', size: 'lg', icon: 'check', cls: 'pos-charge' });
  const update = () => {
    const { qty, amount } = calc(state, price);
    result.textContent = state.mode === 'amount' ? `= ${fmtLitres(qty)} (${dec(qty)} L)` : `= ${money(amount)}`;
    totalEl.textContent = money(amount);
    chargeBtn.lastChild.textContent = `Charge ${money(amount)}`;
  };
  const doCharge = () => {
    const { qty } = calc(state, price);
    if (!(qty > 0)) return;
    charge({
      state,
      sale: { type: 'fuel', shiftId: shift.id, attendantId: reading.attendantId, lines: [{ productId: p.id, nozzleId: n.id, qty, price, discount: 0, taxRate: p.taxRate, cost: p.cost }] },
      onDone: () => { state.value = ''; state.customerId = ''; state.vehicleId = ''; state.odometer = ''; state.method = 'cash'; redraw(); },
    });
  };
  chargeBtn.addEventListener('click', doCharge);
  const input = h('input', {
    class: 'input pos-amount', type: 'number', step: 'any', min: 0, value: state.value, inputmode: 'decimal', 'aria-label': state.mode === 'amount' ? 'Amount' : 'Litres',
    placeholder: state.mode === 'amount' ? 'Amount' : 'Litres',
    onInput: (e) => { state.value = e.target.value; update(); },
    onKeydown: (e) => { if (e.key === 'Enter') doCharge(); },
  });
  update();
  setTimeout(() => input.focus(), 30);
  return h('div', { class: 'stack' },
    h('div', { class: 'row between' },
      h('div', {}, h('div', { class: 'strong' }, `${p.name} · ${nozzleLabel(n)}`), h('div', { class: 'xs muted' }, `${money(price)}/L · ${employeeName(reading.attendantId)}`)),
      seg({ items: [{ key: 'amount', label: 'Amount' }, { key: 'litres', label: 'Litres' }], active: state.mode, onChange: (k) => { state.mode = k; state.value = ''; redraw(); } })),
    input, result,
    h('div', { class: 'chips' }, QUICK[state.mode].map((q) => h('button', { class: 'chip', type: 'button', onClick: () => { state.value = String(q); input.value = q; update(); } }, state.mode === 'amount' ? money(q) : `${q} L`))),
    paymentBlock(state, { productId: p.id, onChange: (full) => (full ? redraw() : null) }),
    h('div', { class: 'row between' }, h('span', { class: 'muted' }, 'Total'), totalEl),
    chargeBtn);
}
