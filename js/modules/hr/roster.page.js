// Roster planner: weekly grid of shifts per employee with conflict checks and coverage.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { shortDate, dayName, hours, date as fmtDate } from '../../core/format.js';
import { today, startOfWeek, addDays, isWeekend } from '../../core/time.js';
import { pageHeader, card, button, badge } from '../../components/ui.js';
import { openModal, confirm, toast } from '../../components/overlay.js';
import { rosterFor, leaveOn, holidayOn } from '../../services/hr/timesheet.js';
import { templates, weekDates, setRoster, copyWeek, conflicts, coverage, shiftHoursOf, POSTS } from '../../services/hr/roster.js';
import { activeEmployees } from '../../services/station.js';
import { empCell } from './hr-ui.js';

export const SHIFT_COLOR = { Morning: 'var(--shift-morning)', Evening: 'var(--shift-evening)', Night: 'var(--shift-night)', Office: 'var(--primary)' };
const DEPT_ORDER = { Forecourt: 0, Shop: 1, Office: 2 };

export function shiftCell(r, { conflict, leave, holiday, onClick } = {}) {
  if (!r || r.template === 'Off') {
    return h('button', { class: ['shift-cell', 'off', conflict && 'conflict'], onClick, title: conflict?.join('\n') }, h('b', r ? 'Off' : '—'), leave ? h('span', 'On leave') : h('span', ' '));
  }
  return h('button', { class: ['shift-cell', conflict && 'conflict'], style: { '--c': SHIFT_COLOR[r.template] || 'var(--primary)' }, onClick, title: conflict?.join('\n') || `${r.template} ${r.start}–${r.end}` },
    h('b', `${r.template}${leave ? ' · Leave' : ''}${holiday ? ' · Hol' : ''}`), h('span', `${r.start}–${r.end}`), r.post ? h('span', { class: 'muted ellipsis', style: { maxWidth: '110px' } }, r.post) : null);
}

function editCell(emp, date, onSaved) {
  const current = rosterFor(emp.id, date);
  let template = current?.template || 'Off';
  let post = current?.post || '';
  const chips = h('div', { class: 'chips' });
  const postSel = h('select', { class: 'select', 'aria-label': 'Post', onChange: (e) => { post = e.target.value; } },
    h('option', { value: '' }, '—'), POSTS.map((p) => h('option', { value: p, selected: p === post }, p)));
  const drawChips = () => chips.replaceChildren(...templates().map((t) => h('button', { class: ['chip', t.name === template && 'active'], onClick: () => { template = t.name; drawChips(); } },
    t.name === 'Off' ? 'Off' : `${t.name} ${t.start}–${t.end}`)));
  drawChips();
  const m = openModal({
    title: `${emp.name} · ${dayName(date)} ${fmtDate(date)}`,
    body: h('div', { class: 'stack' }, h('div', { class: 'field' }, h('label', 'Shift'), chips), h('div', { class: 'field' }, h('label', 'Post / position'), postSel),
      leaveOn(emp.id, date) && h('div', { class: 'demo-banner small' }, icon('plane', 16), 'Employee has approved leave on this day.')),
    actions: [button({ label: 'Cancel', onClick: () => m.close() }), button({ label: 'Save', variant: 'primary', icon: 'check', onClick: () => {
      setRoster(emp.id, date, template, post);
      m.close();
      onSaved();
    } })],
  });
}

export function render(el, _p, query) {
  let monday = startOfWeek(query.week || today());
  const editable = can('roster.edit');
  const host = h('div');
  const title = h('span');

  function draw() {
    const dates = weekDates(monday);
    title.textContent = `${shortDate(dates[0])} – ${shortDate(dates[6])} ${dates[6].slice(0, 4)}`;
    const staff = activeEmployees().sort((a, b) => DEPT_ORDER[a.department] - DEPT_ORDER[b.department] || a.designation.localeCompare(b.designation) || a.name.localeCompare(b.name));
    let issues = 0;
    const rows = staff.map((emp) => {
      const c = conflicts(emp.id, monday);
      issues += Object.keys(c.byDate).length + c.week.length;
      return h('tr', {},
        h('td', {}, empCell(emp, `${emp.designation} · ${emp.department}`)),
        dates.map((d) => h('td', { class: [isWeekend(d) && 'weekend'] }, shiftCell(rosterFor(emp.id, d), {
          conflict: c.byDate[d], leave: Boolean(leaveOn(emp.id, d)), holiday: Boolean(holidayOn(d)),
          onClick: editable ? () => editCell(emp, d, draw) : null,
        }))),
        h('td', { class: 'num' }, h('span', { class: c.week.length ? 'neg strong' : 'strong', title: c.week.join('') }, hours(c.hours))));
    });
    const cov = dates.map(coverage);
    host.replaceChildren(
      issues ? h('div', { class: 'demo-banner', style: { margin: '12px 16px 0' } }, icon('alert', 18), `${issues} roster issue${issues > 1 ? 's' : ''} this week (double booking, short rest or excess hours) — outlined in red.`) : null,
      h('div', { class: 'table-wrap' }, h('table', { class: 'cal roster' },
        h('thead', h('tr', h('th', 'Employee'), dates.map((d) => h('th', { class: [isWeekend(d) && 'weekend', d === today() && 'today'] }, `${dayName(d)} ${shortDate(d)}`, holidayOn(d) ? h('div', { class: 'xs', style: { color: 'var(--warning)' } }, holidayOn(d).name) : null)), h('th', { class: 'num' }, 'Hours'))),
        h('tbody', rows),
        h('tfoot', h('tr', h('td', h('b', 'Coverage')), cov.map((c) => h('td', {}, h('div', { class: 'coverage' },
          ['Morning', 'Evening', 'Night'].map((t) => h('span', { title: `${t}: ${c[t]} staff`, style: { '--c': SHIFT_COLOR[t] } }, `${t[0]} ${c[t]}`))))), h('td'))))));
  }

  const shift = (n) => { monday = addDays(monday, n * 7); draw(); };
  const copy = async () => {
    if (!(await confirm({ title: 'Copy last week?', message: 'This replaces this week’s roster with last week’s shifts for every employee.', okLabel: 'Copy roster' }))) return;
    const n = copyWeek(addDays(monday, -7), monday, activeEmployees().map((e) => e.id));
    toast(`Copied ${n} roster entries`);
    draw();
  };

  el.append(
    pageHeader({ title: 'Roster planner', crumbs: 'HR', desc: 'Plan who works which shift and post. The roster pre-fills attendants when a shift is opened.',
      actions: [editable && button({ label: 'Copy last week', icon: 'copy', onClick: copy })] }),
    card({
      title: h('span', { class: 'row' }, button({ icon: 'chevronLeft', title: 'Previous week', variant: 'ghost', size: 'sm', onClick: () => shift(-1) }), title, button({ icon: 'chevronRight', title: 'Next week', variant: 'ghost', size: 'sm', onClick: () => shift(1) })),
      actions: [button({ label: 'This week', size: 'sm', onClick: () => { monday = startOfWeek(today()); draw(); } }),
        h('div', { class: 'legend', style: { marginTop: 0 } }, Object.entries(SHIFT_COLOR).map(([k, c]) => h('span', {}, h('span', { class: 'dot', style: { color: c } }), k))),
        !editable && badge('View only')],
      flush: true, body: host,
    }));
  draw();
}
