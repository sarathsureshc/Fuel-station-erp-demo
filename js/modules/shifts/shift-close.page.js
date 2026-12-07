// Close shift wizard: Readings → Cash count → Review → closeShift().
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, litres, dec } from '../../core/format.js';
import { navigate } from '../../core/router.js';
import { pageHeader, card, button, stepper, fuelChip, statList, emptyState } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { toast, openModal } from '../../components/overlay.js';
import { round2, nozzleLitres } from '../../services/calc.js';
import { nozzleLabel, employeeName } from '../../services/station.js';
import { shiftTotals, closeShift } from '../../services/shift.js';
import { varianceBadge } from './shifts.page.js';

const STEPS = ['Meter readings', 'Cash count', 'Review & close'];
const DENOMS = [100, 50, 20, 10, 5, 1, 0.25, 0.1, 0.05];

// Typical litres for a nozzle in this template (average of the last 7 closed shifts) — used by "Read pumps".
function typicalLitres(shift, nozzleId) {
  const past = db.filter('shifts', (s) => s.template === shift.template && s.status !== 'open').slice(-7);
  const vals = past.map((s) => s.readings.find((r) => r.nozzleId === nozzleId)).filter(Boolean).map(nozzleLitres);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 400;
}

export function render(el, { id }) {
  const shift = db.get('shifts', id);
  if (!shift || shift.status !== 'open') { el.append(emptyState({ title: 'This shift is not open', action: button({ label: 'Back to shifts', onClick: () => navigate('/shifts') }) })); return; }
  const state = { step: 0, closings: {}, counted: {} };
  shift.readings.forEach((r) => { state.closings[r.nozzleId] = { closing: null, testLitres: 0 }; });
  const host = h('div', { class: 'stack' });
  const preview = () => shiftTotals({ ...shift, readings: shift.readings.map((r) => ({ ...r, ...state.closings[r.nozzleId] })), settlements: Object.entries(state.counted).map(([employeeId, counted]) => ({ employeeId, counted })) });

  const draw = () => host.replaceChildren(stepper(STEPS, state.step), [readingsStep, cashStep, reviewStep][state.step]());

  function readingsStep() {
    const totals = h('div');
    const drawTotals = () => { const t = preview(); totals.replaceChildren(statList([{ label: 'Litres', value: litres(t.litres) }, { label: 'Fuel amount', value: money(t.fuelAmount), total: true }])); };
    const readPumps = () => {
      shift.readings.forEach((r) => { state.closings[r.nozzleId] = { closing: round2(r.opening + typicalLitres(shift, r.nozzleId) * (0.9 + Math.random() * 0.2)), testLitres: 0 }; });
      draw();
    };
    const rows = shift.readings.map((r) => {
      const c = state.closings[r.nozzleId];
      const out = h('span');
      const update = () => { const l = c.closing === null ? null : round2(c.closing - r.opening - (c.testLitres || 0)); out.textContent = l === null ? '—' : litres(l); out.className = l !== null && l < 0 ? 'neg strong' : 'strong'; drawTotals(); };
      const closingIn = h('input', { class: 'input num', type: 'number', step: 'any', min: r.opening, value: c.closing ?? '', 'aria-label': `Closing ${nozzleLabel(db.get('nozzles', r.nozzleId))}`, onInput: (e) => { c.closing = e.target.value === '' ? null : Number(e.target.value); update(); } });
      const testIn = h('input', { class: 'input num', type: 'number', step: 'any', min: 0, value: c.testLitres || '', style: { width: '90px' }, 'aria-label': 'Test litres', onInput: (e) => { c.testLitres = Number(e.target.value) || 0; update(); } });
      update();
      return h('tr', h('td', { class: 'strong' }, nozzleLabel(db.get('nozzles', r.nozzleId))), h('td', fuelChip(db.get('tanks', db.get('nozzles', r.nozzleId).tankId)?.productId)),
        h('td', employeeName(r.attendantId)), h('td', { class: 'num' }, dec(r.opening)), h('td', { class: 'num' }, closingIn), h('td', { class: 'num' }, testIn), h('td', { class: 'num' }, out));
    });
    const next = () => {
      const bad = shift.readings.find((r) => { const c = state.closings[r.nozzleId]; return c.closing === null || c.closing < r.opening; });
      if (bad) return toast(`Check the closing reading for ${nozzleLabel(db.get('nozzles', bad.nozzleId))}`, 'warning');
      state.step = 1; draw();
    };
    return card({
      title: 'Closing meter readings', sub: 'Enter the totaliser on each nozzle. Test litres are pumped back into the tank.',
      actions: [button({ label: 'Read pumps (demo)', icon: 'zap', size: 'sm', onClick: readPumps })],
      body: h('div', { class: 'stack' },
        h('div', { class: 'table-wrap readings' }, h('table', { class: 'table' }, h('thead', h('tr', ['Nozzle', 'Product', 'Attendant', 'Opening', 'Closing', 'Test L', 'Litres sold'].map((x, i) => h('th', { class: i > 2 ? 'num' : '' }, x)))), h('tbody', rows))),
        h('div', { class: 'row between wrap' }, totals, button({ label: 'Next: cash count', variant: 'primary', icon: 'chevronRight', onClick: next }))),
    });
  }

  function cashStep() {
    const t = preview();
    const cards = t.perEmployee.map((p) => {
      const result = h('span');
      const update = () => { const v = state.counted[p.employeeId]; result.replaceChildren(varianceBadge(v === undefined ? null : round2(v - p.expected))); };
      const input = h('input', { class: 'input num', type: 'number', step: 'any', min: 0, value: state.counted[p.employeeId] ?? '', 'aria-label': `Counted cash ${employeeName(p.employeeId)}`, onInput: (e) => { state.counted[p.employeeId] = e.target.value === '' ? undefined : Number(e.target.value); update(); } });
      update();
      return h('div', { class: 'settle-card' },
        h('div', { class: 'row between' }, h('h3', employeeName(p.employeeId)), result),
        statList([{ label: 'Fuel', value: money(p.fuelAmount) }, { label: 'Shop', value: money(p.shopAmount) }, { label: 'Less non-cash', value: `−${money(p.nonCash)}` }, { label: 'Expected cash', value: money(p.expected), total: true }]),
        h('div', { class: 'row' }, input,
          button({ label: 'Count notes', icon: 'cash', size: 'sm', onClick: () => denomCounter((v) => { input.value = v; state.counted[p.employeeId] = v; update(); }) }),
          button({ label: 'Exact', size: 'sm', variant: 'ghost', onClick: () => { input.value = p.expected; state.counted[p.employeeId] = p.expected; update(); } })));
    });
    const next = () => {
      if (t.perEmployee.some((p) => state.counted[p.employeeId] === undefined)) return toast('Enter counted cash for every employee', 'warning');
      state.step = 2; draw();
    };
    return card({
      title: 'Cash count per employee', sub: 'Each employee hands in their cash. Expected = their meter sales + shop sales − card, mobile and credit receipts.',
      body: h('div', { class: 'stack' }, h('div', { class: 'grid c2' }, cards),
        h('div', { class: 'row between' }, button({ label: 'Back', onClick: () => { state.step = 0; draw(); } }), button({ label: 'Next: review', variant: 'primary', icon: 'chevronRight', onClick: next }))),
    });
  }

  function reviewStep() {
    const t = preview();
    const submit = () => {
      try {
        closeShift(shift.id, { closings: state.closings, counted: state.counted });
        toast(`${shift.number} closed — awaiting manager approval`);
        navigate(`/shifts/${shift.id}`);
      } catch (err) { toast(err.message, 'danger'); }
    };
    return h('div', { class: 'grid c2-1' },
      card({ title: 'Settlement', flush: true, body: table({ rows: t.perEmployee, columns: [
        { key: 'employeeId', label: 'Employee', render: (p) => employeeName(p.employeeId) },
        { key: 'expected', label: 'Expected', align: 'right', render: (p) => money(p.expected), total: (r) => money(sum(r, (p) => p.expected)) },
        { key: 'counted', label: 'Counted', align: 'right', render: (p) => money(p.counted), total: (r) => money(sum(r, (p) => p.counted)) },
        { key: 'variance', label: 'Result', align: 'right', render: (p) => varianceBadge(p.variance) },
      ] }) }),
      card({ title: 'Totals', body: h('div', { class: 'stack' },
        statList([
          { label: 'Litres sold', value: litres(t.litres) }, { label: 'Fuel amount', value: money(t.fuelAmount) }, { label: 'Shop sales', value: money(t.shopAmount) },
          { label: 'Non-cash', value: money(t.nonCashTotal) }, { label: 'Expected cash', value: money(t.expectedCash) }, { label: 'Counted cash', value: money(t.countedCash), total: true },
        ]),
        h('div', { class: 'row between' }, h('span', { class: 'muted' }, 'Overall'), h('span', { class: ['variance-hero', t.variance < 0 ? 'neg' : 'pos'] }, money(t.variance, { sign: true }))),
        h('div', { class: 'row between' }, button({ label: 'Back', onClick: () => { state.step = 1; draw(); } }), button({ label: 'Close shift', icon: 'lock', variant: 'primary', onClick: submit }))) }));
  }

  el.append(pageHeader({ crumbs: h('a', { href: `#/shifts/${shift.id}` }, `← ${shift.number}`), title: `Close ${shift.template.toLowerCase()} shift ${shift.number}`, desc: 'Staff are clocked out automatically when the shift closes.' }), host);
  draw();
}

function denomCounter(onUse) {
  const counts = {};
  const totalEl = h('div', { class: 'big-total' }, money(0));
  const recalc = () => { totalEl.textContent = money(DENOMS.reduce((a, d) => a + d * (counts[d] || 0), 0)); };
  const m = openModal({
    title: 'Count cash by denomination',
    body: h('div', { class: 'stack' }, h('div', { class: 'denoms' }, DENOMS.map((d) => h('label', h('span', { style: { width: '54px' } }, money(d)), '×',
      h('input', { class: 'input num', type: 'number', min: 0, 'aria-label': `Count of ${d}`, onInput: (e) => { counts[d] = Number(e.target.value) || 0; recalc(); } })))), totalEl),
    actions: [button({ label: 'Cancel', onClick: () => m.close() }), button({ label: 'Use total', variant: 'primary', onClick: () => { onUse(round2(DENOMS.reduce((a, d) => a + d * (counts[d] || 0), 0))); m.close(); } })],
  });
}
