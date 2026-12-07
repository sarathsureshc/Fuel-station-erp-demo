// POS payment block: method buttons, credit customer/vehicle, split payment; and the charge flow.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money } from '../../core/format.js';
import { round2 } from '../../services/calc.js';
import { checkCredit, createSale, saleTotal } from '../../services/sales.js';
import { outstanding } from '../../services/credit.js';
import { button, badge } from '../../components/ui.js';
import { openModal, promptText, toast, confirm, printDoc } from '../../components/overlay.js';
import { receiptDoc } from '../sales/receipt.js';

const METHODS = [
  { key: 'cash', label: 'Cash', icon: 'cash' },
  { key: 'card', label: 'Card', icon: 'card' },
  { key: 'mobile', label: 'Mobile', icon: 'phone' },
  { key: 'account', label: 'Fleet / Credit', icon: 'idcard' },
];
const SPLIT = ['cash', 'card', 'mobile'];

// state: { method, customerId, vehicleId, odometer, split, splits }; productId filters vehicles (fuel only).
export function paymentBlock(state, { onChange, productId, allowSplit = false }) {
  const methods = h('div', { class: 'pay-grid' }, METHODS.map((m) => h('button', {
    class: ['pay-btn', state.method === m.key && !state.split && 'active'], type: 'button',
    onClick: () => { state.method = m.key; state.split = false; onChange(true); },
  }, icon(m.icon, 18), m.label)));
  const parts = [h('div', { class: 'small strong muted' }, 'Payment'), methods];
  if (allowSplit) {
    parts.push(h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: state.split, onChange: (e) => { state.split = e.target.checked; onChange(true); } }), 'Split payment across methods'));
  }
  if (state.split) parts.push(splitInputs(state, onChange));
  else if (state.method === 'account') parts.push(accountFields(state, onChange, productId));
  return h('div', { class: 'stack tight' }, parts);
}

function splitInputs(state, onChange) {
  return h('div', { class: 'stack tight' }, SPLIT.map((m) => h('div', { class: 'row' },
    h('span', { class: 'grow small' }, METHODS.find((x) => x.key === m).label),
    h('input', { class: 'input num', type: 'number', step: 'any', min: 0, style: { width: '140px' }, value: state.splits[m] || '', 'aria-label': `${m} amount`,
      onInput: (e) => { state.splits[m] = e.target.value; onChange(false); } }))));
}

function accountFields(state, onChange, productId) {
  const customers = db.filter('customers', (c) => c.active !== false);
  const vehicles = db.filter('vehicles', (v) => v.customerId === state.customerId && v.active !== false && (!productId || v.productId === productId));
  const c = db.get('customers', state.customerId);
  const out = c ? outstanding(c.id) : 0;
  return h('div', { class: 'stack tight' },
    h('select', { class: 'select', 'aria-label': 'Customer', onChange: (e) => { state.customerId = e.target.value; state.vehicleId = ''; onChange(true); } },
      h('option', { value: '' }, 'Select account customer…'),
      customers.map((x) => h('option', { value: x.id, selected: x.id === state.customerId }, `${x.name} (${x.type})`))),
    c && h('div', { class: 'row between xs' }, h('span', { class: 'muted' }, `Outstanding ${money(out)} of ${money(c.creditLimit)}`),
      out > c.creditLimit ? badge('Over limit', 'danger') : badge(`${money(c.creditLimit - out)} available`, 'success')),
    c && h('div', { class: 'row' },
      h('select', { class: 'select', 'aria-label': 'Vehicle', onChange: (e) => { state.vehicleId = e.target.value; onChange(false); } },
        h('option', { value: '' }, vehicles.length ? 'Vehicle…' : 'No matching vehicle'),
        vehicles.map((v) => h('option', { value: v.id, selected: v.id === state.vehicleId }, v.plate))),
      h('input', { class: 'input num', type: 'number', placeholder: 'Odometer', value: state.odometer || '', 'aria-label': 'Odometer', onInput: (e) => { state.odometer = e.target.value; } })));
}

// Build payments array for a total; returns { payments } or { error }.
export function buildPayments(state, total) {
  if (state.split) {
    const payments = SPLIT.map((m) => ({ method: m, amount: round2(Number(state.splits[m]) || 0) })).filter((p) => p.amount > 0);
    const paid = round2(payments.reduce((a, p) => a + p.amount, 0));
    if (Math.abs(paid - total) > 0.01) return { error: `Split amounts (${money(paid)}) must equal ${money(total)}` };
    return { payments };
  }
  if (state.method === 'account') {
    const c = db.get('customers', state.customerId);
    if (!c) return { error: 'Select the account customer' };
    return { payments: [{ method: c.type === 'fleet' ? 'fleet' : 'credit', amount: total }] };
  }
  return { payments: [{ method: state.method, amount: total }] };
}

// Credit limit policy: block (manager override with reason) or warn (confirm).
async function passCreditCheck(state, total) {
  if (state.method !== 'account' || state.split) return { ok: true };
  const res = checkCredit(state.customerId, total);
  if (res.ok) return { ok: true };
  if (db.settings().creditMode === 'warn') return { ok: await confirm({ title: 'Credit limit exceeded', message: `${res.error}. Continue anyway?`, okLabel: 'Continue' }) };
  if (!can('pos.override')) { toast('Credit limit exceeded — ask a manager to override', 'danger'); return { ok: false }; }
  const reason = await promptText({ title: 'Manager override', message: res.error, label: 'Override reason', okLabel: 'Override & charge' });
  return { ok: Boolean(reason), reason };
}

export async function charge({ state, sale, onDone }) {
  const total = round2(sale.lines.reduce((a, l) => a + l.qty * l.price - (l.discount || 0), 0));
  const { payments, error } = buildPayments(state, total);
  if (error) return toast(error, 'warning');
  const credit = await passCreditCheck(state, total);
  if (!credit.ok) return;
  try {
    const account = state.method === 'account' && !state.split;
    const saved = createSale({ ...sale, payments, customerId: account ? state.customerId : null, vehicleId: account ? state.vehicleId : null, odometer: account ? Number(state.odometer) || null : null });
    if (credit.reason) db.update('sales', saved.id, { overrideReason: credit.reason }, 'override');
    successModal(saved, onDone);
  } catch (err) { toast(err.message, 'danger'); }
}

function successModal(sale, onDone) {
  const m = openModal({
    title: 'Sale complete',
    body: h('div', { class: 'stack', style: { alignItems: 'center', textAlign: 'center' } },
      h('div', { class: 'empty-icon', style: { background: 'var(--success-soft)', color: 'var(--success)', width: '56px', height: '56px', borderRadius: '50%', display: 'grid', placeItems: 'center' } }, icon('check', 28)),
      h('div', { class: 'big-total' }, money(saleTotal(sale))),
      h('div', { class: 'muted' }, `${sale.number} · ${sale.payments.map((p) => p.method).join(' + ')}`)),
    actions: [
      button({ label: 'Print receipt', icon: 'printer', onClick: () => printDoc(receiptDoc(sale)) }),
      button({ label: 'New sale', variant: 'primary', icon: 'plus', onClick: () => { m.close(); onDone(); } }),
    ],
  });
}
