// Drawer, modal (confirm / prompt), toast and print helpers.
import { h, icon } from '../core/dom.js';
import { button } from './ui.js';

let lastFocus = null;

function trapEsc(close) {
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}

// Returns { close, body }. actions: array of nodes; body: node.
export function openDrawer({ title, sub, body, actions = [], wide = false }) {
  lastFocus = document.activeElement;
  const overlay = h('div', { class: 'overlay' });
  const panel = h('aside', { class: ['drawer', wide && 'wide'], role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'drawer-head' },
      h('div', { class: 'grow' }, h('h2', title), sub && h('div', { class: 'small muted' }, sub)),
      button({ icon: 'x', variant: 'ghost', title: 'Close', onClick: () => close() })),
    h('div', { class: 'drawer-body' }, body),
    actions.length ? h('div', { class: 'drawer-foot' }, actions) : null);
  const untrap = trapEsc(() => close());
  function close() {
    untrap();
    overlay.remove();
    panel.remove();
    lastFocus?.focus?.();
  }
  overlay.addEventListener('click', close);
  document.body.append(overlay, panel);
  setTimeout(() => panel.querySelector('input:not([readonly]), select, textarea')?.focus(), 50);
  return { close, panel };
}

export function openModal({ title, body, actions = [], wide = false }) {
  const overlay = h('div', { class: 'overlay' });
  const box = h('div', { class: ['modal', wide && 'wide'], role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'row' }, h('h2', { class: 'grow' }, title), button({ icon: 'x', variant: 'ghost', size: 'sm', title: 'Close', onClick: () => close() })),
    body, actions.length ? h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, actions) : null);
  const untrap = trapEsc(() => close());
  function close() {
    untrap();
    overlay.remove();
    box.remove();
  }
  overlay.addEventListener('click', close);
  document.body.append(overlay, box);
  return { close, box };
}

export function confirm({ title, message, okLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const done = (v) => { m.close(); resolve(v); };
    const m = openModal({
      title,
      body: h('p', { class: 'muted' }, message),
      actions: [
        button({ label: 'Cancel', onClick: () => done(false) }),
        button({ label: okLabel, variant: danger ? 'danger' : 'primary', onClick: () => done(true) }),
      ],
    });
  });
}

// Ask for a required reason text.
export function promptText({ title, message, label = 'Reason', okLabel = 'Save' }) {
  return new Promise((resolve) => {
    const input = h('textarea', { class: 'textarea', rows: 3, 'aria-label': label });
    const done = (v) => { m.close(); resolve(v); };
    const m = openModal({
      title,
      body: h('div', { class: 'stack tight' }, message && h('p', { class: 'muted' }, message), h('label', { class: 'small muted' }, label), input),
      actions: [
        button({ label: 'Cancel', onClick: () => done(null) }),
        button({ label: okLabel, variant: 'primary', onClick: () => (input.value.trim() ? done(input.value.trim()) : input.focus()) }),
      ],
    });
    setTimeout(() => input.focus(), 30);
  });
}

let toastRoot = null;
const TOAST_ICON = { success: 'checkCircle', danger: 'alert', warning: 'alert', info: 'info' };

export function toast(message, tone = 'success') {
  if (!toastRoot) {
    toastRoot = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastRoot);
  }
  const t = h('div', { class: ['toast', tone] }, icon(TOAST_ICON[tone] || 'info', 18), message);
  toastRoot.append(t);
  setTimeout(() => t.remove(), 3200);
}

// Render a document node into the print area and open the print dialog.
export function printDoc(node) {
  let area = document.getElementById('print-area');
  if (!area) {
    area = h('div', { id: 'print-area' });
    document.body.append(area);
  }
  area.replaceChildren(node);
  setTimeout(() => window.print(), 50);
}
