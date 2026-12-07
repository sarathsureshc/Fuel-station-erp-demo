// Forecourt diagram: tanks piped to dispensers (like a control-room mimic). Grey when normal, red/amber when not.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { litres, money, date as fmtDate } from '../../core/format.js';
import { today, addDays } from '../../core/time.js';
import { s } from '../../components/chart.js';
import { card, fuelColor } from '../../components/ui.js';
import { tankGauge } from '../../components/widgets.js';
import { nozzleLitres, round2 } from '../../services/calc.js';
import { fuels, activeTanks, employeeName, priceAt, productName } from '../../services/station.js';
import { tankStock, daysOfCover, reconciliation } from '../../services/tank.js';
import { currentShift } from '../../services/shift.js';

const ROW = 76;
const TANK_W = 330;
const LANE_X = 372;
const LANE_GAP = 26;
const DISP_X = 560;
const W = 960;

function tankState(tank) {
  const stock = tankStock(tank);
  const pct = (stock / tank.capacity) * 100;
  const variance = [1, 2, 3, 4, 5, 6, 7].map((i) => reconciliation(tank.id, addDays(today(), -i))).find((r) => r.status === 'out');
  return { stock, pct, low: pct < tank.lowPct, cover: daysOfCover(tank), variance };
}

function tankNote(st) {
  if (st.low) return { cls: 'fc-alarm', text: `Below reorder level, about ${st.cover?.toFixed(1) ?? '?'} days left` };
  if (st.variance) return { cls: 'fc-warn', text: `Variance out of tolerance on ${fmtDate(st.variance.date)}` };
  return { cls: 'fc-muted', text: st.cover !== null ? `${st.cover.toFixed(1)} days of cover` : '' };
}

function tankRow(tank, i) {
  const st = tankState(tank);
  const y = 6 + i * ROW;
  const fill = (Math.max(0, Math.min(100, st.pct)) / 100) * TANK_W;
  const clip = `fc-clip-${tank.id}`;
  const note = tankNote(st);
  const product = db.get('products', tank.productId);
  return s('a', { href: `#/tanks/${tank.id}`, class: ['fc-tank', st.low && 'low'].filter(Boolean).join(' '), 'aria-label': `${tank.code} ${product?.name}, ${Math.round(st.pct)}% full. ${note.text}` },
    s('text', { x: 0, y: y + 14, class: 'fc-label' }, s('tspan', { class: 'fc-strong' }, tank.code), `  ${product?.name || ''}`),
    s('text', { x: TANK_W, y: y + 15, 'text-anchor': 'end', class: 'fc-fig' }, `${Math.round(st.pct)}%`),
    s('clipPath', { id: clip }, s('rect', { x: 0, y: y + 22, width: TANK_W, height: 24, rx: 12 })),
    s('rect', { x: 0, y: y + 22, width: TANK_W, height: 24, rx: 12, class: 'fc-cyl' }),
    s('rect', { x: 0, y: y + 22, width: fill, height: 24, fill: fuelColor(product), 'clip-path': `url(#${clip})` }),
    s('rect', { x: 0.5, y: y + 22.5, width: TANK_W - 1, height: 23, rx: 11.5, class: 'fc-cyl-edge' }),
    s('line', { x1: (tank.lowPct / 100) * TANK_W, x2: (tank.lowPct / 100) * TANK_W, y1: y + 19, y2: y + 49, class: 'fc-reorder' }),
    s('text', { x: 0, y: y + 63, class: note.cls }, `${litres(st.stock)} of ${litres(tank.capacity, { compact: true })}${note.text ? `.  ${note.text}` : ''}`));
}

function dispenserFacts(shift) {
  const yesterday = addDays(today(), -1);
  const litresBy = {};
  db.filter('shifts', (x) => x.date === yesterday && x.status !== 'open').forEach((x) => x.readings.forEach((r) => {
    const n = db.get('nozzles', r.nozzleId);
    if (n) litresBy[n.dispenserId] = round2((litresBy[n.dispenserId] || 0) + nozzleLitres(r));
  }));
  const staffBy = {};
  (shift?.readings || []).forEach((r) => {
    const n = db.get('nozzles', r.nozzleId);
    if (n) (staffBy[n.dispenserId] ||= new Set()).add(employeeName(r.attendantId).split(' ')[0]);
  });
  return { litresBy, staffBy };
}

function dispenserRow(d, i, tanks, facts) {
  const y = 6 + i * ROW;
  const nozzles = db.filter('nozzles', (n) => n.dispenserId === d.id && n.active !== false).sort((a, b) => a.number - b.number);
  const staff = [...(facts.staffBy[d.id] || [])].join(', ') || 'Unattended';
  const pipes = nozzles.map((n, k) => {
    const ti = tanks.findIndex((t) => t.id === n.tankId);
    if (ti < 0) return null;
    const ny = y + 22 + k * 22;
    const ty = 6 + ti * ROW + 34;
    const lane = LANE_X + ti * LANE_GAP;
    const color = fuelColor(db.get('products', tanks[ti].productId));
    return {
      pipe: s('path', { d: `M${TANK_W + 4},${ty} H${lane} V${ny} H${DISP_X}`, class: 'fc-pipe', stroke: color }),
      port: [s('circle', { cx: DISP_X, cy: ny, r: 3.5, fill: color }),
        s('text', { x: DISP_X + 72, y: ny + 4, class: 'fc-muted' }, `N${n.number}  ${productName(tanks[ti].productId)}`)],
    };
  }).filter(Boolean);
  return s('g', {},
    pipes.map((p) => p.pipe),
    s('a', { href: '#/shifts', 'aria-label': `Dispenser ${d.code}, ${staff}, ${litres(facts.litresBy[d.id] || 0)} yesterday` },
      s('rect', { x: DISP_X, y: y + 4, width: W - DISP_X - 1, height: 60, rx: 4, class: 'fc-disp' }),
      s('text', { x: DISP_X + 16, y: y + 42, class: 'fc-fig fc-big' }, d.code),
      s('text', { x: W - 16, y: y + 28, 'text-anchor': 'end', class: 'fc-label' }, staff),
      s('text', { x: W - 16, y: y + 48, 'text-anchor': 'end', class: 'fc-muted' }, `${litres(facts.litresBy[d.id] || 0)} yesterday`),
      pipes.map((p) => p.port)));
}

function diagram() {
  const tanks = activeTanks();
  const dispensers = db.filter('dispensers', (d) => d.active !== false);
  const facts = dispenserFacts(currentShift());
  const height = Math.max(tanks.length, dispensers.length) * ROW + 4;
  return s('svg', { viewBox: `0 0 ${W} ${height}`, class: 'forecourt-svg', role: 'group', 'aria-label': 'Forecourt: tanks and dispensers' },
    dispensers.map((d, i) => dispenserRow(d, i, tanks, facts)),
    tanks.map(tankRow));
}

const priceBoard = () => h('div', { class: 'price-board', 'aria-label': 'Pump prices today' }, fuels().map((p) => h('span', {},
  h('span', { class: 'dot', style: { color: fuelColor(p) } }), p.name, h('b', money(priceAt(p.id))))));

// Narrow screens get plain tank cylinders instead of the diagram.
export function forecourtCard(onTank) {
  const list = h('div', { class: 'tanks forecourt-list' }, activeTanks().map((t) => tankGauge({ tank: t, product: db.get('products', t.productId), stock: tankStock(t), onClick: () => onTank(t) })));
  return card({ title: 'Forecourt', sub: 'Book stock since the last dip; pumps show who is on them now', actions: [priceBoard()], body: h('div', {}, diagram(), list) });
}
