// UI primitives: buttons, badges, cards, KPIs, page header, tabs, empty states, avatars, chips.
import { h, icon } from '../core/dom.js';

export function button({ label, icon: ico, variant = 'secondary', size, onClick, title, disabled, type = 'button', cls }) {
  return h('button', {
    type, title, disabled, onClick,
    class: ['btn', `btn-${variant}`, size && `btn-${size}`, !label && 'btn-icon', cls],
    'aria-label': !label ? title : null,
  }, ico && icon(ico, size === 'lg' ? 20 : 16), label);
}

export const badge = (text, tone = '') => h('span', { class: ['badge', tone] }, text);

const STATUS_TONE = {
  open: 'info', draft: 'info', sent: 'info', pending: 'warning', partial: 'warning', low: 'warning', review: 'warning',
  closed: 'success', paid: 'success', received: 'success', approved: 'success', done: 'success', ok: 'success', active: 'success',
  void: 'danger', overdue: 'danger', rejected: 'danger', short: 'danger', resigned: 'danger', cancelled: '',
  excess: 'accent', 'on-leave': 'info',
};
export const statusBadge = (status) => badge(String(status).replace(/^\w/, (c) => c.toUpperCase()), STATUS_TONE[status] || '');

export function card({ title, sub, actions, body, flush = false, cls }) {
  return h('section', { class: ['card', cls] },
    title && h('div', { class: 'card-head' },
      h('div', { class: 'grow' }, h('h2', title), sub && h('div', { class: 'sub' }, sub)),
      actions && h('div', { class: 'row' }, actions)),
    h('div', { class: ['card-body', flush && 'flush'] }, body));
}

// A figure in a ruled strip. Colour only when alarm is set; deltas are plain text with what they compare to.
export function kpi({ label, value, delta, deltaLabel = 'vs previous day', hint, alarm = false, hero = false }) {
  const hasDelta = delta !== undefined && delta !== null && Number.isFinite(delta);
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
  return h('div', { class: ['kpi', alarm && 'alarm'] },
    h('span', { class: 'kpi-label' }, label),
    h('div', { class: ['kpi-value', hero && 'hero'] }, value),
    hasDelta && h('div', { class: ['kpi-delta', delta < -5 && 'down'] }, h('b', `${sign}${Math.abs(delta).toFixed(1)}%`), ` ${deltaLabel}`),
    hint && h('div', { class: 'xs muted' }, hint));
}

export function pageHeader({ title, crumbs, desc, actions }) {
  return h('header', { class: 'page-head' },
    h('div', {},
      crumbs && h('div', { class: 'crumbs' }, crumbs),
      h('h1', title),
      desc && h('p', { class: 'desc' }, desc)),
    actions && h('div', { class: 'actions' }, actions));
}

// Arrow keys move between tabs (roving tabindex), per the WAI-ARIA tabs pattern.
function arrowNav(e) {
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!keys[e.key]) return;
  const list = [...e.currentTarget.querySelectorAll('button')];
  const next = list[(list.indexOf(document.activeElement) + keys[e.key] + list.length) % list.length];
  e.preventDefault();
  next?.focus();
  next?.click();
}

export function tabs({ items, active, onChange }) {
  return h('div', { class: 'tabs', role: 'tablist', onKeydown: arrowNav }, items.map((it) => h('button', {
    class: ['tab', it.key === active && 'active'], role: 'tab', type: 'button', 'aria-selected': String(it.key === active),
    tabindex: it.key === active ? '0' : '-1', onClick: () => onChange(it.key),
  }, it.label, it.count ? h('span', { class: 'badge warning' }, it.count) : null)));
}

export function seg({ items, active, onChange }) {
  return h('div', { class: 'seg', role: 'group', onKeydown: arrowNav }, items.map((it) => h('button', {
    class: it.key === active ? 'active' : '', type: 'button', 'aria-pressed': String(it.key === active), onClick: () => onChange(it.key),
  }, it.label)));
}

export function emptyState({ icon: ico = 'box', title, text, action }) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(ico, 28)),
    h('h3', title), text && h('p', text), action);
}

export function statList(items) {
  return h('dl', { class: 'stat-list' }, items.filter(Boolean).map((it) => h('div', { class: it.total ? 'total' : '' },
    h('dt', it.label), h('dd', { class: it.tone || '' }, it.value))));
}

export function avatar(name, size = '') {
  const initials = String(name).split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return h('span', { class: ['avatar', size], 'aria-hidden': 'true' }, initials);
}

export const codeChip = (code) => h('span', { class: ['code', code], title: CODE_LABELS[code] || code }, code === 'NA' ? '–' : code);
export const CODE_LABELS = { P: 'Present', LT: 'Late', H: 'Half-day', A: 'Absent', L: 'Leave', HOL: 'Holiday', WO: 'Weekly off', NA: 'Not employed / future' };

export function fuelColor(product) {
  return `var(--fuel-${product?.color || 'other'})`;
}

// Takes the product record so the component stays free of data access.
export function fuelChip(p) {
  return h('span', { class: 'fuel-chip' }, h('span', { class: 'dot', style: { color: fuelColor(p) } }), p?.name || '—');
}

export function progress(pctValue, color = 'var(--text-muted)') {
  return h('div', { class: 'bar' }, h('span', { style: { width: `${Math.max(0, Math.min(100, pctValue))}%`, background: color } }));
}

export function stepper(steps, active) {
  return h('div', { class: 'stepper' }, steps.flatMap((s, i) => [
    i > 0 && h('span', { class: 'step-sep' }),
    h('span', { class: ['step', i === active && 'active', i < active && 'done'] },
      h('span', { class: 'n' }, i < active ? '✓' : i + 1), s),
  ]));
}

export function sectionTitle(text, extra) {
  return h('div', { class: 'row between' }, h('h2', text), extra);
}
