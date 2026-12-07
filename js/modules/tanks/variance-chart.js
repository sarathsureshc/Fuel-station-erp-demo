// Variance % bars around a zero line with a shaded tolerance band (supports negatives).
import { pct, shortDate } from '../../core/format.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  if (text !== undefined) el.textContent = text;
  return el;
};

// points: [{ date, pct }] (pct may be null), tol: tolerance %
export function varianceChart(points, tol) {
  const W = 720;
  const H = 220;
  const pad = { l: 46, r: 8, t: 10, b: 24 };
  const max = Math.max(tol * 2, ...points.map((p) => Math.abs(p.pct || 0))) * 1.1;
  const y = (v) => pad.t + ((max - v) / (2 * max)) * (H - pad.t - pad.b);
  const slot = (W - pad.l - pad.r) / points.length;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Daily stock variance percent', preserveAspectRatio: 'none' });
  svg.append(s('rect', { x: pad.l, y: y(tol), width: W - pad.l - pad.r, height: y(-tol) - y(tol), class: 'tol-band' }));
  [max, tol, 0, -tol, -max].forEach((v) => svg.append(s('text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, pct(v, 1))));
  svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: y(0), y2: y(0), class: 'zero-line' }));
  points.forEach((p, i) => {
    const x = pad.l + slot * i + slot * 0.2;
    if (p.pct !== null && p.pct !== undefined) {
      const out = Math.abs(p.pct) > tol;
      const rect = s('rect', { x, y: Math.min(y(p.pct), y(0)), width: slot * 0.6, height: Math.max(1, Math.abs(y(p.pct) - y(0))), rx: 2, fill: out ? 'var(--danger)' : 'var(--primary)' });
      rect.append(s('title', {}, `${shortDate(p.date)}: ${pct(p.pct, 2)}`));
      svg.append(rect);
    }
    if (i % Math.ceil(points.length / 10) === 0) svg.append(s('text', { x: x + slot * 0.3, y: H - 6, 'text-anchor': 'middle' }, shortDate(p.date)));
  });
  return svg;
}
