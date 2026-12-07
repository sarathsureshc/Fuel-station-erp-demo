// Attendance: today's board, monthly register (code grid) and timesheets for a date range.
import { h } from '../../core/dom.js';
import { time, hours, shortDate, dayName, int, monthName } from '../../core/format.js';
import { today, monthOf, monthDays, addDays, dateRange, isWeekend } from '../../core/time.js';
import { pageHeader, card, kpi, tabs, codeChip, badge, emptyState, CODE_LABELS } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { filterBar } from '../../components/widgets.js';
import { toCSV, download } from '../../core/csv.js';
import { daySummary } from '../../services/hr/timesheet.js';
import { activeEmployees } from '../../services/station.js';
import { empCell, dayChip, openTimesheetDrawer, monthInput, dateInput, empName } from './hr-ui.js';
import { SHIFT_COLOR } from './roster.page.js';

const TABS = [{ key: 'today', label: 'Today' }, { key: 'register', label: 'Monthly register' }, { key: 'timesheets', label: 'Timesheets' }];

function todayBoard(redraw) {
  const t = today();
  const staff = activeEmployees();
  const sums = staff.map((e) => ({ emp: e, s: daySummary(e.id, t) }));
  const count = (fn) => sums.filter(({ s }) => fn(s)).length;
  const cards = sums.filter(({ s }) => s.status !== 'WO' || s.clockIn).map(({ emp, s }) => h('button', { class: 'card att-card', onClick: () => openTimesheetDrawer(emp.id, t, redraw) },
    empCell(emp),
    h('div', { class: 'row between' }, dayChip(s), s.open ? badge('On duty', 'success') : s.clockOut ? badge('Clocked out') : null),
    h('div', { class: 'xs muted' }, s.roster && s.roster.template !== 'Off'
      ? h('span', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'dot', style: { color: SHIFT_COLOR[s.roster.template] } }), `${s.roster.template} ${s.roster.start}–${s.roster.end} · ${s.roster.post || ''}`)
      : 'Not rostered'),
    h('div', { class: 'row between small' }, h('span', `In ${time(s.clockIn)}`), h('span', `Out ${s.clockOut ? time(s.clockOut) : '—'}`), s.late ? h('span', { class: 'neg strong' }, `+${s.late} min late`) : null)));
  const off = sums.filter(({ s }) => s.status === 'WO' && !s.clockIn).map(({ emp }) => emp.name);
  return h('div', { class: 'stack' },
    h('div', { class: 'grid kpis' },
      kpi({ label: 'On duty now', value: int(count((s) => s.open)), icon: 'clock', tone: 'success' }),
      kpi({ label: 'Late today', value: int(count((s) => s.status === 'LT')), icon: 'alert', tone: 'accent' }),
      kpi({ label: 'Not clocked in', value: int(count((s) => s.notIn || s.status === 'A')), icon: 'user', tone: 'danger' }),
      kpi({ label: 'On leave', value: int(count((s) => s.status === 'L')), icon: 'plane', tone: 'info' }),
      kpi({ label: 'Starting later', value: int(count((s) => s.upcoming)), icon: 'calendar' })),
    h('div', { class: 'att-grid' }, cards),
    off.length ? h('p', { class: 'small muted' }, `Weekly off today: ${off.join(', ')}`) : null);
}

function register(month, redraw) {
  const days = monthDays(month);
  const staff = activeEmployees();
  const rows = staff.map((emp) => {
    const sums = days.map((d) => daySummary(emp.id, d));
    const c = (st) => sums.filter((s) => s.status === st).length;
    return h('tr', {},
      h('td', {}, empCell(emp)),
      sums.map((s) => h('td', { class: isWeekend(s.date) && 'weekend' }, h('button', { class: 'reg-cell', title: `${shortDate(s.date)}: ${CODE_LABELS[s.status]}${s.ot ? ` · OT ${hours(s.ot)}` : ''}`, onClick: () => openTimesheetDrawer(emp.id, s.date, redraw) },
        codeChip(s.status), s.ot >= 0.5 ? h('span', { class: 'ot-dot', title: 'Overtime' }) : null))),
      h('td', { class: 'num strong' }, c('P') + c('LT') + c('H') * 0.5),
      h('td', { class: 'num' }, c('LT') || '—'),
      h('td', { class: ['num', c('A') && 'neg strong'] }, c('A') || '—'),
      h('td', { class: 'num' }, c('L') || '—'),
      h('td', { class: 'num' }, hours(sums.reduce((a, s) => a + s.ot, 0))));
  });
  return h('div', {},
    h('div', { class: 'table-wrap' }, h('table', { class: 'cal register' },
      h('thead', h('tr', h('th', 'Employee'), days.map((d) => h('th', { class: [isWeekend(d) && 'weekend', d === today() && 'today'] }, h('div', d.slice(8)), h('div', { class: 'muted', style: { fontWeight: 400 } }, dayName(d)[0]))),
        ['Present', 'Late', 'Absent', 'Leave', 'OT'].map((t) => h('th', { class: 'num' }, t)))),
      h('tbody', rows))),
    h('div', { class: 'legend', style: { padding: '12px 16px' } }, ['P', 'LT', 'H', 'A', 'L', 'HOL', 'WO'].map((c) => h('span', {}, codeChip(c), CODE_LABELS[c])), h('span', {}, h('span', { class: 'ot-dot static' }), 'Overtime')));
}

function timesheets(state, redraw) {
  const rows = activeEmployees().filter((e) => !state.employeeId || e.id === state.employeeId)
    .flatMap((e) => dateRange(state.from, state.to).map((d) => daySummary(e.id, d)))
    .filter((s) => s.clockIn || (s.roster && s.roster.template !== 'Off' && s.status !== 'NA'));
  const columns = [
    { key: 'date', label: 'Date', render: (s) => `${shortDate(s.date)} ${dayName(s.date)}` },
    { key: 'employeeId', label: 'Employee', render: (s) => empName(s.employeeId), sort: (s) => empName(s.employeeId), csv: (s) => empName(s.employeeId) },
    { key: 'roster', label: 'Scheduled', sortable: false, render: (s) => (s.roster ? `${s.roster.template} ${s.roster.start}–${s.roster.end}` : '—'), csv: (s) => (s.roster ? `${s.roster.start}-${s.roster.end}` : '') },
    { key: 'clockIn', label: 'In', render: (s) => time(s.clockIn), csv: (s) => time(s.clockIn) },
    { key: 'clockOut', label: 'Out', render: (s) => (s.clockIn && !s.clockOut ? badge(s.date === today() ? 'On duty' : 'Missing', s.date === today() ? 'success' : 'danger') : time(s.clockOut)), csv: (s) => time(s.clockOut) },
    { key: 'worked', label: 'Worked', align: 'right', render: (s) => hours(s.worked), total: (r) => hours(sum(r, (s) => s.worked)) },
    { key: 'late', label: 'Late', align: 'right', render: (s) => (s.late ? h('span', { class: 'neg' }, `${s.late}m`) : '—'), total: (r) => `${sum(r, (s) => s.late)}m` },
    { key: 'early', label: 'Early out', align: 'right', render: (s) => (s.early ? `${s.early}m` : '—') },
    { key: 'ot', label: 'OT', align: 'right', render: (s) => (s.ot ? h('span', { class: 'pos' }, hours(s.ot)) : '—'), total: (r) => hours(sum(r, (s) => s.ot)) },
    { key: 'status', label: 'Status', render: (s) => h('span', { class: 'row' }, codeChip(s.status), s.corrected ? badge('Corrected', 'warning') : null), csv: (s) => s.status },
  ];
  const exportBtn = h('button', { class: 'btn btn-secondary btn-sm', onClick: () => download(`timesheets_${state.from}_${state.to}.csv`, toCSV(columns, rows)) }, 'Export CSV');
  return h('div', {},
    filterBar({
      values: state, onChange: (v) => { Object.assign(state, v); redraw(); }, extra: exportBtn,
      filters: [{ key: 'employeeId', label: 'Employees', options: activeEmployees().map((e) => ({ value: e.id, label: e.name })) }],
    }),
    h('div', { class: 'row', style: { padding: '10px 16px', gap: '8px' } }, h('span', { class: 'small muted' }, 'From'), dateInput(state.from, (v) => { state.from = v; redraw(); }, 'From'), h('span', { class: 'small muted' }, 'to'), dateInput(state.to, (v) => { state.to = v; redraw(); }, 'To')),
    rows.length ? table({ columns, rows, sortKey: 'date', pageSize: 50, onRowClick: (s) => openTimesheetDrawer(s.employeeId, s.date, redraw) }) : emptyState({ icon: 'clock', title: 'No timesheets in this range' }));
}

export function render(el, _p, query) {
  const state = { tab: query.tab || 'today', month: monthOf(today()), from: addDays(today(), -6), to: today(), employeeId: '' };
  const host = h('div', { class: 'stack' });
  const draw = () => {
    const body = {
      today: () => card({ title: `Today · ${shortDate(today())}`, sub: 'Live attendance from the time clock and shift open/close. Click a person to see punches.', body: todayBoard(draw) }),
      register: () => card({ title: `Attendance register · ${monthName(state.month)}`, sub: 'Click any day to view or correct the timesheet.', actions: [monthInput(state.month, (m) => { state.month = m; draw(); })], flush: true, body: register(state.month, draw) }),
      timesheets: () => card({ title: 'Daily timesheets', sub: 'Scheduled vs actual work timings for each person and day.', flush: true, body: timesheets(state, draw) }),
    }[state.tab]();
    host.replaceChildren(tabs({ items: TABS, active: state.tab, onChange: (k) => { state.tab = k; draw(); } }), body);
  };
  el.append(pageHeader({ title: 'Attendance', crumbs: 'HR', desc: 'Who is on duty, who is late, and every person’s daily work timings.', actions: [h('a', { class: 'btn btn-secondary', href: '#/time-clock' }, 'Open time clock')] }), host);
  draw();
}
