// Dependency-free SVG charts: stacked bar, line, donut. Hover shows a tooltip; every chart can switch to a data table.
import { h } from '../core/dom.js';

const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => v !== undefined && el.setAttribute(k, v));
  kids.flat(Infinity).forEach((k) => k && el.append(k instanceof Node ? k : document.createTextNode(k)));
  return el;
}

let tip = null;
function showTip(e, text) {
  if (!tip) { tip = h('div', { class: 'chart-tip' }); document.body.append(tip); }
  tip.textContent = text;
  tip.style.display = 'block';
  tip.style.left = `${e.clientX + 12}px`;
  tip.style.top = `${e.clientY - 28}px`;
}
const hideTip = () => { if (tip) tip.style.display = 'none'; };
function hover(el, text) {
  el.addEventListener('mousemove', (e) => showTip(e, text));
  el.addEventListener('mouseleave', hideTip);
  el.classList.add('hit');
  return el;
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1);
}

const legend = (series) => h('div', { class: 'legend' }, series.map((sr) => h('span', {},
  h('span', { class: 'dot', style: { color: sr.color } }), sr.name)));

// Keyboard/screen-reader alternative to hover: the same numbers as a table.
function dataTable(labels, series, fmt) {
  return h('div', { class: 'chart-table table-wrap' }, h('table', { class: 'table' },
    h('thead', h('tr', h('th', ''), series.map((sr) => h('th', { class: 'num' }, sr.name)))),
    h('tbody', labels.map((l, i) => h('tr', h('td', l), series.map((sr) => h('td', { class: 'num' }, fmt(sr.values[i] || 0))))))));
}

function withTable(svg, labels, series, fmt) {
  const chartView = h('div', {}, svg);
  const tableView = h('div', { hidden: true }, dataTable(labels, series, fmt));
  const btn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button', 'aria-pressed': 'false', onClick: () => {
    const showTable = tableView.hidden;
    tableView.hidden = !showTable;
    chartView.hidden = showTable;
    btn.setAttribute('aria-pressed', String(showTable));
    btn.textContent = showTable ? 'Show chart' : 'Show table';
  } }, 'Show table');
  return h('div', {}, chartView, tableView, h('div', { class: 'chart-foot' }, legend(series), btn));
}

function frame(width, height, max, fmt) {
  const pad = { l: 52, r: 8, t: 10, b: 24 };
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const y = pad.t + (height - pad.t - pad.b) * (1 - f);
    return [s('line', { x1: pad.l, x2: width - pad.r, y1: y, y2: y, class: 'grid-line' }),
      s('text', { x: pad.l - 8, y: y + 4, 'text-anchor': 'end' }, fmt(max * f))];
  });
  return { pad, grid };
}

// series: [{ name, color, values: [] }]
export function barChart({ labels, series, height = 240, fmt = (v) => Math.round(v), stacked = true, ariaLabel = 'Bar chart' }) {
  const width = 720;
  const totals = labels.map((_, i) => (stacked ? series.reduce((a, sr) => a + (sr.values[i] || 0), 0) : Math.max(...series.map((sr) => sr.values[i] || 0))));
  const max = niceMax(Math.max(...totals, 0));
  const { pad, grid } = frame(width, height, max, fmt);
  const plotH = height - pad.t - pad.b;
  const slot = (width - pad.l - pad.r) / labels.length;
  const bw = Math.min(36, slot * 0.62);
  const bars = labels.map((label, i) => {
    let y0 = pad.t + plotH;
    const x = pad.l + slot * i + (slot - bw) / 2;
    const rects = series.map((sr, si) => {
      const v = sr.values[i] || 0;
      const bh = (v / max) * plotH;
      const w = stacked ? bw : bw / series.length;
      const rx = stacked ? x : x + w * si;
      const y = stacked ? y0 - bh : pad.t + plotH - bh;
      if (stacked) y0 -= bh;
      return hover(s('rect', { x: rx, y, width: Math.max(w - (stacked ? 0 : 2), 1), height: Math.max(bh, 0), fill: sr.color, rx: 1 }), `${label}, ${sr.name}: ${fmt(v)}`);
    });
    const showLabel = labels.length <= 16 || i % Math.ceil(labels.length / 12) === 0;
    return [rects, showLabel && s('text', { x: x + bw / 2, y: height - 6, 'text-anchor': 'middle' }, label)];
  });
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart', role: 'img', 'aria-label': ariaLabel, preserveAspectRatio: 'none' }, grid, bars);
  return withTable(svg, labels, series, fmt);
}

export function lineChart({ labels, series, height = 220, fmt = (v) => Math.round(v), ariaLabel = 'Line chart', area = true }) {
  const width = 720;
  const max = niceMax(Math.max(...series.flatMap((sr) => sr.values), 0));
  const { pad, grid } = frame(width, height, max, fmt);
  const plotH = height - pad.t - pad.b;
  const step = (width - pad.l - pad.r) / Math.max(labels.length - 1, 1);
  const pt = (v, i) => [pad.l + step * i, pad.t + plotH - (v / max) * plotH];
  const lines = series.map((sr) => {
    const pts = sr.values.map(pt);
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');
    const fill = area && series.length === 1 ? s('path', { d: `${d} L${pts.at(-1)[0]},${pad.t + plotH} L${pad.l},${pad.t + plotH} Z`, fill: sr.color, opacity: 0.12 }) : null;
    const dots = pts.map(([x, y], i) => hover(s('circle', { cx: x, cy: y, r: 3.5, fill: sr.color }), `${labels[i]}, ${sr.name}: ${fmt(sr.values[i])}`));
    return [fill, s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }), dots];
  });
  const xl = labels.map((l, i) => (labels.length <= 14 || i % Math.ceil(labels.length / 10) === 0
    ? s('text', { x: pad.l + step * i, y: height - 6, 'text-anchor': 'middle' }, l) : null));
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart', role: 'img', 'aria-label': ariaLabel, preserveAspectRatio: 'none' }, grid, lines, xl);
  return withTable(svg, labels, series, fmt);
}

// items: [{ label, value, color }]
export function donutChart({ items, size = 180, center, fmt = (v) => Math.round(v), ariaLabel = 'Donut chart' }) {
  const total = items.reduce((a, it) => a + it.value, 0) || 1;
  const r = 70;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = items.map((it) => {
    const len = (it.value / total) * c;
    const el = hover(s('circle', {
      cx: 90, cy: 90, r, fill: 'none', stroke: it.color, 'stroke-width': 20,
      'stroke-dasharray': `${len} ${c - len}`, 'stroke-dashoffset': -offset, transform: 'rotate(-90 90 90)',
    }), `${it.label}: ${fmt(it.value)} (${((it.value / total) * 100).toFixed(1)}%)`);
    offset += len;
    return el;
  });
  const svg = s('svg', { viewBox: '0 0 180 180', width: size, height: size, class: 'chart', role: 'img', 'aria-label': ariaLabel },
    s('circle', { cx: 90, cy: 90, r, fill: 'none', stroke: 'var(--surface-2)', 'stroke-width': 20 }), arcs,
    center && s('text', { x: 90, y: 88, 'text-anchor': 'middle', class: 'donut-value' }, center.value),
    center && s('text', { x: 90, y: 106, 'text-anchor': 'middle' }, center.label));
  const list = h('div', { class: 'stack tight grow' }, items.map((it) => h('div', { class: 'row between small' },
    h('span', { class: 'row' }, h('span', { class: 'dot', style: { color: it.color } }), it.label),
    h('span', { class: 'row gap-3' }, h('span', { class: 'strong num' }, fmt(it.value)), h('span', { class: 'muted num minw-pct' }, `${((it.value / total) * 100).toFixed(0)}%`)))));
  return h('div', { class: 'row wrap gap-6' }, svg, list);
}

// Small inline sparkline (no axes).
export function sparkline(values, color = 'var(--primary)', w = 120, hgt = 32) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const step = w / Math.max(values.length - 1, 1);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${i * step},${hgt - ((v - min) / (max - min || 1)) * (hgt - 4) - 2}`).join(' ');
  return s('svg', { viewBox: `0 0 ${w} ${hgt}`, width: w, height: hgt, 'aria-hidden': 'true' },
    s('path', { d, fill: 'none', stroke: color, 'stroke-width': 1.8 }));
}
