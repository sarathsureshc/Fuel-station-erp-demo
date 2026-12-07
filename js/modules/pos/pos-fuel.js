// POS fuel tab: nozzles grouped by dispenser (left) and amount or litres entry with keypad and payment (right).
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, dec, litres as fmtLitres } from '../../core/format.js';
import { round2, round3, litresForAmount } from '../../services/calc.js';
import { nozzleLabel, productOfNozzle, employeeName } from '../../services/station.js';
import { button, emptyState, fuelColor, seg } from '../../components/ui.js';
import { keypad } from '../../components/widgets.js';
import { paymentBlock, charge } from './pos-payment.js';

const QUICK = { amount: [100, 500, 1000, 2000], litres: [10, 20, 40, 60] };

function nozzleTile(shift, state, redraw, r) {
  const n = db.get('nozzles', r.nozzleId);
  const p = productOfNozzle(n);
  const price = shift.prices.find((x) => x.productId === p.id)?.price;
  return h('button', {
    class: ['tile', state.nozzleId === n.id && 'selected'], style: { '--c': fuelColor(p) }, type: 'button', 'aria-pressed': String(state.nozzleId === n.id),
    onClick: () => { state.nozzleId = n.id; state.value = ''; redraw(); },
  },
  h('span', { class: 't-sub' }, `Nozzle ${n.number}`),
  h('span', { class: 't-title' }, p.name),
  h('span', { class: 't-price' }, `${money(price)}/L`));
}

// Cashiers think in pumps: one column per dispenser with its nozzles and attendant.
export function fuelTiles(shift, state, redraw) {
  const byDispenser = {};
  shift.readings.forEach((r) => (byDispenser[db.get('nozzles', r.nozzleId)?.dispenserId] ||= []).push(r));
  return h('div', { class: 'dispensers' }, Object.entries(byDispenser).map(([dId, readings]) => {
    const staff = [...new Set(readings.map((r) => employeeName(r.attendantId).split(' ')[0]))].join(', ');
    return h('section', { class: 'dispenser', 'aria-label': `Dispenser ${db.get('dispensers', dId)?.code}` },
      h('div', { class: 'dispenser-head' }, h('b', db.get('dispensers', dId)?.code || '—'), h('span', { class: 'xs muted' }, staff)),
      h('div', { class: 'tiles' }, readings.map((r) => nozzleTile(shift, state, redraw, r))));
  }));
}

function calc(state, price) {
  const v = Number(state.value) || 0;
  const qty = state.mode === 'amount' ? litresForAmount(v, price) : round3(v);
  return { qty, amount: round2(qty * price) };
}

export function fuelPanel(shift, state, redraw) {
  const reading = shift.readings.find((r) => r.nozzleId === state.nozzleId);
  if (!reading) return emptyState({ icon: 'fuel', title: 'Choose a nozzle', text: 'Tap the pump and nozzle the customer is filling from.' });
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
  const press = (k) => {
    if (k === 'del') state.value = state.value.slice(0, -1);
    else if (k !== '.' || !state.value.includes('.')) state.value += k;
    input.value = state.value;
    update();
  };
  update();
  if (window.matchMedia('(pointer: fine)').matches) setTimeout(() => input.focus(), 30);
  return h('div', { class: 'stack' },
    h('div', { class: 'row between' },
      h('div', {}, h('div', { class: 'strong' }, `${nozzleLabel(n)} ${p.name}`), h('div', { class: 'xs muted' }, `${money(price)}/L, attendant ${employeeName(reading.attendantId)}`)),
      seg({ items: [{ key: 'amount', label: 'Amount' }, { key: 'litres', label: 'Litres' }], active: state.mode, onChange: (k) => { state.mode = k; state.value = ''; redraw(); } })),
    input, result,
    keypad(press),
    h('div', { class: 'chips' }, QUICK[state.mode].map((q) => h('button', { class: 'chip', type: 'button', onClick: () => { state.value = String(q); input.value = q; update(); } }, state.mode === 'amount' ? money(q, { whole: true }) : `${q} L`))),
    paymentBlock(state, { productId: p.id, onChange: (full) => (full ? redraw() : null) }),
    h('div', { class: 'row between pos-total' }, h('span', { class: 'muted' }, 'Total'), totalEl),
    chargeBtn);
}
