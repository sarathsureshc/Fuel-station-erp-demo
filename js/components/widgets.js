// Domain widgets: tank gauge, filter bar, PIN pad, time bar, print document shell.
import { h, icon } from '../core/dom.js';
import { db } from '../core/db.js';
import { litres, date, dateTime } from '../core/format.js';
import { fuelColor } from './ui.js';
import { optionsFor } from './form.js';

export function tankGauge({ tank, stock, onClick }) {
  const product = db.get('products', tank.productId);
  const pctFill = Math.max(0, Math.min(100, (stock / tank.capacity) * 100));
  const low = pctFill < tank.lowPct;
  return h('button', { class: 'tank', style: { background: 'none', border: 'none', cursor: onClick ? 'pointer' : 'default' }, onClick, 'aria-label': `${tank.code} ${Math.round(pctFill)}%` },
    h('div', { class: 'tank-body' },
      h('div', { class: 'tank-fill', style: { height: `${pctFill}%`, background: fuelColor(product) } }),
      h('div', { class: 'tank-low', style: { bottom: `${tank.lowPct}%` } }),
      h('div', { class: 'tank-pct' }, `${Math.round(pctFill)}%`)),
    h('div', { class: 'strong' }, tank.code, ' · ', product?.name),
    h('div', { class: ['small', low ? 'neg strong' : 'muted'] }, `${litres(stock)} / ${litres(tank.capacity, { compact: true })}`),
    low && h('span', { class: 'badge danger' }, icon('alert', 12), 'Low level'));
}

// filters: [{ key, label, type: 'select'|'date', options|ref }]; returns element; calls onChange(values)
export function filterBar({ search, filters = [], values = {}, onChange, extra }) {
  const state = { ...values };
  const fire = () => onChange({ ...state });
  const searchEl = search && h('div', { class: 'search' }, icon('search', 16),
    h('input', { class: 'input', type: 'search', placeholder: search, value: state.q || '', 'aria-label': search,
      onInput: (e) => { state.q = e.target.value; fire(); } }));
  const controls = filters.map((f) => {
    if (f.type === 'date') {
      return h('input', { class: 'input', type: 'date', value: state[f.key] || '', 'aria-label': f.label, title: f.label,
        onChange: (e) => { state[f.key] = e.target.value; fire(); } });
    }
    return h('select', { class: 'select', 'aria-label': f.label, onChange: (e) => { state[f.key] = e.target.value; fire(); } },
      h('option', { value: '' }, `All ${f.label.toLowerCase()}`),
      optionsFor(f).map((o) => h('option', { value: o.value, selected: String(state[f.key]) === String(o.value) }, o.label)));
  });
  return h('div', { class: 'filter-bar' }, searchEl, controls, extra && h('div', { class: 'right row' }, extra));
}

export function pinPad({ length = 4, onComplete, dark = false }) {
  let value = '';
  const dots = h('div', { class: 'pin-dots', style: { color: dark ? '#fff' : 'var(--text)' } });
  const drawDots = () => dots.replaceChildren(...Array.from({ length }, (_, i) => h('span', { class: i < value.length ? 'on' : '' })));
  const press = (k) => {
    if (k === 'del') value = value.slice(0, -1);
    else if (k === 'clr') value = '';
    else if (value.length < length) value += k;
    drawDots();
    if (value.length === length) {
      const v = value;
      value = '';
      setTimeout(() => { drawDots(); onComplete(v); }, 120);
    }
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'];
  const pad = h('div', { class: 'pin-pad' }, keys.map((k) => h('button', { type: 'button', onClick: () => press(k), 'aria-label': k },
    k === 'del' ? '⌫' : k === 'clr' ? 'C' : k)));
  const onKey = (e) => {
    if (!document.body.contains(pad)) return document.removeEventListener('keydown', onKey);
    if (/^\d$/.test(e.key)) press(e.key);
    if (e.key === 'Backspace') press('del');
  };
  document.addEventListener('keydown', onKey);
  drawDots();
  return h('div', { class: 'stack', style: { alignItems: 'center' } }, dots, pad);
}

// Timeline of a day 00–24h: scheduled (dashed), actual (green), late (amber), overtime (blue).
export function timeBar({ schedStart, schedEnd, actStart, actEnd, base = 0, span = 24 }) {
  const pos = (m) => `${Math.max(0, Math.min(100, ((m / 60 - base) / span) * 100))}%`;
  const width = (a, b) => `${Math.max(0, ((b - a) / 60 / span) * 100)}%`;
  const parts = [];
  if (schedStart !== null) parts.push(h('div', { class: 'sched', style: { left: pos(schedStart), width: width(schedStart, schedEnd) } }));
  if (actStart !== null && actEnd !== null) {
    parts.push(h('div', { class: 'act', style: { left: pos(actStart), width: width(actStart, actEnd) } }));
    if (schedStart !== null && actStart > schedStart) parts.push(h('div', { class: 'late', style: { left: pos(schedStart), width: width(schedStart, actStart) } }));
    if (schedEnd !== null && actEnd > schedEnd) parts.push(h('div', { class: 'ot', style: { left: pos(schedEnd), width: width(schedEnd, actEnd) } }));
  }
  const ticks = Array.from({ length: 7 }, (_, i) => `${String((base + (span / 6) * i) % 24).padStart(2, '0')}:00`);
  return h('div', {}, h('div', { class: 'time-bar' }, parts), h('div', { class: 'time-scale' }, ticks.map((t) => h('span', t))));
}

// Printable document shell with station header.
export function docShell({ title, number, dateStr, body, receipt = false }) {
  const st = db.settings();
  return h('div', { class: ['doc', receipt && 'receipt'] },
    h('div', { class: 'doc-head' },
      h('div', {}, h('h1', st.stationName), h('div', st.address), h('div', `Tel ${st.phone} · Tax ID ${st.taxId}`)),
      h('div', { style: { textAlign: 'right' } }, h('h1', title), number && h('div', number), dateStr && h('div', date(dateStr)))),
    body,
    h('div', { class: 'doc-foot' }, h('span', 'Generated by FuelDesk ERP'), h('span', `Printed ${dateTime(new Date().toISOString())}`)));
}
