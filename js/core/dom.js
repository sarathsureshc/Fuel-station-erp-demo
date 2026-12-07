// Tiny DOM helpers: h() builds elements safely (text children are never parsed as HTML).
import { ICONS } from './icons.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    children.unshift(props);
    props = null;
  }
  for (const [key, val] of Object.entries(props || {})) setProp(el, key, val);
  append(el, children);
  return el;
}

function setProp(el, key, val) {
  if (val === undefined || val === null || val === false) return;
  if (key === 'class') el.className = Array.isArray(val) ? val.filter(Boolean).join(' ') : val;
  else if (key === 'style' && typeof val === 'object') Object.entries(val).forEach(([k, v]) => (k.startsWith('--') ? el.style.setProperty(k, v) : (el.style[k] = v)));
  else if (key.startsWith('on') && typeof val === 'function') el.addEventListener(key.slice(2).toLowerCase(), val);
  else if (key === 'value') el.value = val;
  else if (key === 'checked' || key === 'disabled' || key === 'selected') el[key] = Boolean(val);
  else if (key === 'html') el.innerHTML = val; // trusted static markup only (icons)
  else el.setAttribute(key, val === true ? '' : val);
}

export function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el) {
  el.replaceChildren();
  return el;
}

export function mount(el, ...children) {
  clear(el);
  return append(el, children);
}

export const qs = (sel, root = document) => root.querySelector(sel);

export function icon(name, size = 18) {
  const paths = ICONS[name] || ICONS.circle;
  return h('span', {
    class: 'ico',
    'aria-hidden': 'true',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`,
  });
}

// Hash string to a stable color (avatars).
export function hashColor(text) {
  const palette = ['#0B5C8A', '#0D9488', '#7C3AED', '#DB2777', '#CA8A04', '#16A34A', '#DC2626', '#2563EB', '#9333EA', '#EA580C'];
  let n = 0;
  for (const ch of String(text)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[n % palette.length];
}
