// Global search (Ctrl+K): customers, vehicles, employees, products, receipts, shifts, invoices.
import { h, icon } from '../core/dom.js';
import { db } from '../core/db.js';
import { can } from '../core/auth.js';
import { navigate } from '../core/router.js';
import { openModal } from './overlay.js';

const SOURCES = [
  { col: 'customers', perm: 'customers.view', icon: 'idcard', label: (r) => r.name, sub: (r) => `Customer · ${r.type}`, to: (r) => `/customers/${r.id}` },
  { col: 'vehicles', perm: 'customers.view', icon: 'truck', label: (r) => r.plate, sub: (r) => `Vehicle · ${db.get('customers', r.customerId)?.name}`, to: (r) => `/customers/${r.customerId}` },
  { col: 'employees', perm: 'hr.view', icon: 'user', label: (r) => r.name, sub: (r) => `${r.designation} · ${r.code}`, to: (r) => `/hr/employees/${r.id}` },
  { col: 'products', perm: 'inventory.view', icon: 'box', label: (r) => r.name, sub: (r) => `Product · ${r.code}`, to: (r) => (r.kind === 'fuel' ? '/pricing' : '/inventory') },
  { col: 'shifts', perm: 'shifts.view', icon: 'clock', label: (r) => r.number, sub: (r) => `Shift · ${r.template} ${r.date}`, to: (r) => `/shifts/${r.id}`, key: 'number' },
  { col: 'sales', perm: 'sales.view', icon: 'receipt', label: (r) => r.number, sub: (r) => `Sale · ${r.type}`, to: (r) => `/sales?q=${r.number}`, key: 'number' },
  { col: 'invoices', perm: 'customers.view', icon: 'file', label: (r) => r.number, sub: (r) => `Invoice · ${db.get('customers', r.customerId)?.name}`, to: (r) => `/customers/${r.customerId}`, key: 'number' },
  { col: 'tanks', perm: 'tanks.view', icon: 'cylinder', label: (r) => `Tank ${r.code}`, sub: (r) => db.get('products', r.productId)?.name, to: (r) => `/tanks/${r.id}` },
];

function results(q) {
  const term = q.trim().toLowerCase();
  if (term.length < 2) return [];
  return SOURCES.filter((s) => can(s.perm)).flatMap((s) => db.all(s.col)
    .filter((r) => (s.key ? r[s.key] : s.label(r))?.toLowerCase().includes(term))
    .slice(0, 5).map((r) => ({ icon: s.icon, label: s.label(r), sub: s.sub(r), to: s.to(r) }))).slice(0, 12);
}

export function openSearch() {
  let active = 0;
  let items = [];
  const list = h('div', { class: 'search-results', role: 'listbox' });
  const go = (it) => { m.close(); navigate(it.to); };
  const draw = () => list.replaceChildren(...(items.length ? items.map((it, i) => h('button', { class: i === active ? 'active' : '', role: 'option', onClick: () => go(it) },
    icon(it.icon, 18), h('span', { class: 'grow' }, h('div', { class: 'strong' }, it.label), h('div', { class: 'xs muted' }, it.sub)))) : [h('p', { class: 'muted small', style: { padding: '8px' } }, 'Type at least 2 characters — customers, plates, staff, products, receipts, shifts, invoices…')]));
  const input = h('input', {
    class: 'input', placeholder: 'Search everything…', 'aria-label': 'Search',
    onInput: (e) => { items = results(e.target.value); active = 0; draw(); },
    onKeydown: (e) => {
      if (e.key === 'ArrowDown') { active = Math.min(items.length - 1, active + 1); draw(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); draw(); e.preventDefault(); }
      if (e.key === 'Enter' && items[active]) go(items[active]);
    },
  });
  const m = openModal({ title: 'Search', body: h('div', { class: 'stack tight' }, input, list), wide: true });
  draw();
  setTimeout(() => input.focus(), 30);
}
