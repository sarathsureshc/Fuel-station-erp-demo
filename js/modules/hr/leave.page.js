// Leave: approval queue, calendar, balances per employee and public holidays.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { date as fmtDate, shortDate, dayName, int, monthName } from '../../core/format.js';
import { today, monthOf, monthDays, weekday, isWeekend } from '../../core/time.js';
import { pageHeader, card, button, kpi, statusBadge, badge, avatar, emptyState, tabs } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { form } from '../../components/form.js';
import { openDrawer, promptText, toast } from '../../components/overlay.js';
import { filterBar } from '../../components/widgets.js';
import { decideLeave, balances, leaveTypes, leaveTypeName, leaveDatesInRange } from '../../services/hr/leave.js';
import { activeEmployees } from '../../services/station.js';
import { openLeaveRequest, monthInput, empName, empCell } from './hr-ui.js';

async function decide(l, status, redraw) {
  let note = '';
  if (status === 'rejected') {
    note = await promptText({ title: 'Reject leave request', message: `${empName(l.employeeId)} · ${leaveTypeName(l.leaveTypeId)}`, label: 'Reason for rejection', okLabel: 'Reject' });
    if (!note) return;
  }
  decideLeave(l.id, status, note);
  toast(`Leave ${status}`, status === 'approved' ? 'success' : 'warning');
  redraw();
}

function requestsCard(state, redraw) {
  const rows = db.filter('leaveRequests', (l) => !state.status || l.status === state.status)
    .sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.from.localeCompare(a.from));
  const approver = can('leave.approve');
  return card({
    title: 'Leave requests', flush: true,
    body: [filterBar({ values: state, onChange: (v) => { Object.assign(state, v); redraw(); }, filters: [{ key: 'status', label: 'Statuses', options: ['pending', 'approved', 'rejected', 'cancelled'] }] }),
      table({
        rows, pageSize: 15, empty: emptyState({ icon: 'plane', title: 'No requests', text: 'New requests appear here for approval.' }),
        columns: [
          { key: 'employeeId', label: 'Employee', render: (l) => empCell(db.get('employees', l.employeeId)), sort: (l) => empName(l.employeeId) },
          { key: 'leaveTypeId', label: 'Type', render: (l) => leaveTypeName(l.leaveTypeId) },
          { key: 'from', label: 'Dates', render: (l) => (l.from === l.to ? fmtDate(l.from) : `${fmtDate(l.from)} → ${fmtDate(l.to)}`) },
          { key: 'days', label: 'Days', align: 'right' },
          { key: 'reason', label: 'Reason', render: (l) => h('span', { class: 'small' }, l.reason || '—') },
          { key: 'status', label: 'Status', render: (l) => h('div', {}, statusBadge(l.status), l.note ? h('div', { class: 'xs muted' }, l.note) : null) },
          { key: 'actions', label: '', sortable: false, render: (l) => (l.status === 'pending' && approver ? h('div', { class: 'row' },
            button({ label: 'Approve', icon: 'check', size: 'sm', variant: 'success', onClick: () => decide(l, 'approved', redraw) }),
            button({ label: 'Reject', icon: 'x', size: 'sm', variant: 'ghost', onClick: () => decide(l, 'rejected', redraw) })) : null) },
        ],
      })],
  });
}

function calendarCard(state, redraw) {
  const days = monthDays(state.month);
  const leaves = leaveDatesInRange(days[0], days.at(-1));
  const lead = (weekday(days[0]) + 6) % 7;
  const cells = [...Array(lead).fill(null), ...days];
  const holidays = db.all('holidays');
  return card({
    title: `Leave calendar · ${monthName(state.month)}`, actions: [monthInput(state.month, (m) => { state.month = m; redraw(); })],
    body: h('div', { class: 'month-cal' },
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('div', { class: 'mc-head' }, d)),
      cells.map((d) => (d ? h('div', { class: ['mc-day', isWeekend(d) && 'weekend', d === today() && 'today'] },
        h('div', { class: 'mc-num' }, Number(d.slice(8))),
        holidays.filter((x) => x.date === d).map((x) => h('div', { class: 'mc-item hol' }, x.name)),
        leaves.filter((x) => x.date === d).map((x) => h('div', { class: ['mc-item', x.req.status], title: `${empName(x.req.employeeId)} · ${leaveTypeName(x.req.leaveTypeId)} (${x.req.status})` }, empName(x.req.employeeId).split(' ')[0])))
        : h('div', { class: 'mc-day empty' })))),
  });
}

function balancesCard() {
  const types = leaveTypes();
  const rows = activeEmployees().map((e) => ({ emp: e, bal: balances(e.id) }));
  return card({
    title: `Leave balances ${today().slice(0, 4)}`, sub: 'Days left / yearly quota (pending requests are reserved).', flush: true,
    body: table({
      rows, pageSize: 20, sortKey: 'name', sortDir: 'asc',
      columns: [
        { key: 'name', label: 'Employee', sort: (r) => r.emp.name, render: (r) => h('div', { class: 'row' }, avatar(r.emp.name), r.emp.name) },
        ...types.map((t) => ({ key: t.id, label: t.name, align: 'right', sort: (r) => r.bal.find((b) => b.type.id === t.id).left, render: (r) => {
          const b = r.bal.find((x) => x.type.id === t.id);
          return h('span', { class: b.left <= 2 && t.paid ? 'neg strong' : '' }, `${b.left} / ${b.quota}`);
        } })),
      ],
    }),
  });
}

function addHoliday(redraw) {
  const f = form({ fields: [{ key: 'name', label: 'Holiday name', required: true }, { key: 'date', label: 'Date', type: 'date', required: true }] });
  const d = openDrawer({ title: 'Add public holiday', body: f.el, actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Add holiday', variant: 'primary', onClick: () => {
    const v = f.validate();
    if (!v) return;
    db.insert('holidays', v);
    toast('Holiday added');
    d.close();
    redraw();
  } })] });
}

function holidaysCard(redraw) {
  const rows = [...db.all('holidays')].sort((a, b) => a.date.localeCompare(b.date));
  return card({
    title: 'Public holidays', sub: 'Staff working on a holiday are paid overtime for the whole shift.', flush: true,
    actions: [can('hr.edit') && button({ label: 'Add holiday', icon: 'plus', size: 'sm', onClick: () => addHoliday(redraw) })],
    body: table({ rows, columns: [
      { key: 'date', label: 'Date', render: (x) => `${fmtDate(x.date)} · ${dayName(x.date)}` }, { key: 'name', label: 'Holiday' },
      { key: 'state', label: '', sortable: false, render: (x) => (x.date < today() ? badge('Past') : badge('Upcoming', 'accent')) },
    ] }),
  });
}

export function render(el) {
  const state = { status: '', month: monthOf(today()), tab: 'requests' };
  const host = h('div', { class: 'stack' });
  const draw = () => {
    const all = db.all('leaveRequests');
    const t = today();
    const view = { requests: () => requestsCard(state, draw), calendar: () => calendarCard(state, draw), balances: balancesCard, holidays: () => holidaysCard(draw) }[state.tab]();
    host.replaceChildren(
      h('div', { class: 'grid kpis' },
        kpi({ label: 'Pending approval', value: int(all.filter((l) => l.status === 'pending').length), icon: 'bell', tone: 'accent' }),
        kpi({ label: 'On leave today', value: int(all.filter((l) => l.status === 'approved' && l.from <= t && l.to >= t).length), icon: 'plane', tone: 'info' }),
        kpi({ label: 'Approved this month', value: int(all.filter((l) => l.status === 'approved' && l.from.slice(0, 7) === t.slice(0, 7)).length), icon: 'checkCircle', tone: 'success' }),
        kpi({ label: 'Next holiday', value: (() => { const n = db.all('holidays').filter((x) => x.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0]; return n ? shortDate(n.date) : '—'; })(), icon: 'calendar' })),
      tabs({ items: [{ key: 'requests', label: 'Requests', count: all.filter((l) => l.status === 'pending').length }, { key: 'calendar', label: 'Calendar' }, { key: 'balances', label: 'Balances' }, { key: 'holidays', label: 'Holidays' }], active: state.tab, onChange: (k) => { state.tab = k; draw(); } }),
      view);
  };
  el.append(pageHeader({ title: 'Leave management', crumbs: 'HR', desc: 'Approve requests, see who is away and track balances.', actions: [button({ label: 'New leave request', icon: 'plus', variant: 'primary', onClick: () => openLeaveRequest({ onSaved: draw }) })] }), host);
  draw();
}
