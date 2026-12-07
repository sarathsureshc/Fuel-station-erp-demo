// Domain widgets: tank cylinder, keypad, stacked bar, filter bar, PIN pad, time bar, print document shell.
import { h, icon } from '../core/dom.js';
import { litres, date, dateTime } from '../core/format.js';
import { fuelColor } from './ui.js';
import { optionsFor } from './form.js';

// Horizontal cylinder: level, reorder mark and figures printed beside the fill. Red only when below reorder level.
export function tankGauge({ tank, product, stock, onClick, extra }) {
  const pctFill = Math.max(0, Math.min(100, (stock / tank.capacity) * 100));
  const low = pctFill < tank.lowPct;
  const label = `${tank.code} ${product?.name || ''}, ${Math.round(pctFill)}% full${low ? ', below reorder level' : ''}`;
  return h(onClick ? 'button' : 'div', { class: ['tank', low && 'low'], type: onClick ? 'button' : null, onClick, 'aria-label': label },
    h('div', { class: 'tank-top' },
      h('span', { class: 'fuel-chip' }, h('span', { class: 'dot', style: { color: fuelColor(product) } }), h('b', tank.code), product?.name),
      h('span', { class: 'tank-pct' }, `${Math.round(pctFill)}%`)),
    h('div', { class: 'tank-cyl', 'aria-hidden': 'true' },
      h('span', { class: 'tank-fill', style: { width: `${pctFill}%`, '--c': fuelColor(product) } }),
      h('span', { class: 'tank-reorder', style: { left: `${tank.lowPct}%` } })),
    h('div', { class: 'tank-foot' },
      h('span', `${litres(stock)} of ${litres(tank.capacity, { compact: true })}`),
      low ? h('span', { class: 'tank-alarm' }, 'Below reorder level') : extra));
}

// Numeric keypad for touch entry; onKey receives '0'-'9', '.', or 'del'.
export function keypad(onKey) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];
  return h('div', { class: 'keypad' }, keys.map((k) => h('button', { type: 'button', 'aria-label': k === 'del' ? 'Delete' : k, onClick: () => onKey(k) }, k === 'del' ? '⌫' : k)));
}

// Proportional bar from [{ value, color, label }].
export function stackBar(parts, title) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  return h('div', { class: 'stack-bar', title, role: 'img', 'aria-label': title },
    parts.filter((p) => p.value > 0).map((p) => h('span', { style: { width: `${(p.value / total) * 100}%`, background: p.color } })));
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
  const dots = h('div', { class: ['pin-dots', dark && 'on-ink'] });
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
  return h('div', { class: 'stack items-center' }, dots, pad);
}

// Timeline of a day 00–24h: scheduled (dashed), worked (ink), late (amber), overtime (blue).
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

// Printable document shell; `station` is the settings record for the letterhead.
export function docShell({ station: st, title, number, dateStr, body, receipt = false }) {
  return h('div', { class: ['doc', receipt && 'receipt'] },
    h('div', { class: 'doc-head' },
      h('div', {}, h('h1', st.stationName), h('div', st.address), h('div', `Tel ${st.phone}, Tax ID ${st.taxId}`)),
      h('div', { class: 'text-right' }, h('h1', title), number && h('div', number), dateStr && h('div', date(dateStr)))),
    body,
    h('div', { class: 'doc-foot' }, h('span', 'Generated by FuelDesk ERP'), h('span', `Printed ${dateTime(new Date().toISOString())}`)));
}
