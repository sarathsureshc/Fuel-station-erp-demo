// Tabs whose state lives in the URL (?tab=…), so refresh and back/forward keep the tab.
import { h } from '../core/dom.js';
import { navigate } from '../core/router.js';
import { tabs } from './ui.js';

export function urlTabs({ base, items, active, extra = '' }) {
  return tabs({ items, active, onChange: (key) => navigate(`${base}?tab=${key}${extra}`) });
}

// Default date range: last N days ending today.
export function rangeInputs({ from, to, onChange }) {
  const state = { from, to };
  const input = (key, label) => h('input', {
    class: 'input', type: 'date', value: state[key], 'aria-label': label, title: label,
    onChange: (e) => { state[key] = e.target.value; if (state.from && state.to) onChange({ ...state }); },
  });
  return h('div', { class: 'row' }, input('from', 'From date'), h('span', { class: 'muted' }, '→'), input('to', 'To date'));
}
