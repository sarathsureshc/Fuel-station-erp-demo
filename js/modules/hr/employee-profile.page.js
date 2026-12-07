// Employee profile: header with month stats and tabs for timings, attendance, sales, leave, advances, payslips.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { navigate, refresh } from '../../core/router.js';
import { money, hours, date as fmtDate, monthName } from '../../core/format.js';
import { today, monthOf, addDays } from '../../core/time.js';
import { pageHeader, card, button, avatar, badge, statusBadge, tabs, statList, emptyState } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { monthDays } from '../../core/time.js';
import { daySummary } from '../../services/hr/timesheet.js';
import { employeeSeries } from '../../services/hr/performance.js';
import { payslipsOf } from '../../services/hr/payroll.js';
import { editEmployee } from './employees.page.js';
import { monthInput, kv, dayChip } from './hr-ui.js';
import { timingsView, registerRow, salesView, leaveView, advancesTable, payslipsView } from './profile-tabs.js';
import { openAdvanceForm } from './advances.page.js';

const TABS = [
  { key: 'overview', label: 'Overview' }, { key: 'timings', label: 'Daily timings' }, { key: 'attendance', label: 'Attendance' },
  { key: 'sales', label: 'Sales' }, { key: 'leave', label: 'Leave' }, { key: 'advances', label: 'Advances' }, { key: 'payslips', label: 'Payslips' },
];

function monthStats(emp, month) {
  const days = monthDays(month).filter((d) => d <= today()).map((d) => daySummary(emp.id, d));
  const sales = employeeSeries(emp.id, `${month}-01`, today() < `${month}-31` ? today() : monthDays(month).at(-1));
  const last = payslipsOf(emp.id)[0];
  return h('div', { class: 'mini-stats' },
    kv('Days present', days.filter((s) => ['P', 'LT', 'H'].includes(s.status)).length),
    kv('Late arrivals', days.filter((s) => s.status === 'LT').length),
    kv('Overtime', hours(days.reduce((a, s) => a + s.ot, 0))),
    kv('Sales this month', money(sales.reduce((a, d) => a + d.total, 0), { compact: true })),
    kv('Last net pay', last ? money(last.line.net) : '—'));
}

function overview(emp) {
  const allowances = (emp.allowances || []).reduce((a, x) => a + x.amount, 0);
  const docs = emp.documents || [];
  const soon = addDays(today(), 60);
  return h('div', { class: 'grid c3' },
    card({ title: 'Personal', body: statList([
      { label: 'Phone', value: emp.phone }, { label: 'Date of birth', value: fmtDate(emp.dob) }, { label: 'National ID', value: emp.nationalId || '—' },
      { label: 'Address', value: emp.address || '—' }, { label: 'Emergency contact', value: emp.emergencyContact ? `${emp.emergencyContact.name} · ${emp.emergencyContact.phone}` : '—' },
    ]) }),
    card({ title: 'Job', body: statList([
      { label: 'Code', value: emp.code }, { label: 'Designation', value: emp.designation }, { label: 'Department', value: emp.department },
      { label: 'Employment', value: emp.employmentType }, { label: 'Joined', value: fmtDate(emp.joinDate) }, { label: 'Status', value: statusBadge(emp.status) },
    ]) }),
    card({ title: 'Pay', body: statList([
      { label: 'Salary type', value: emp.salaryType }, { label: 'Basic', value: money(emp.basic) },
      ...(emp.allowances || []).map((a) => ({ label: a.name, value: money(a.amount) })),
      { label: 'Fixed monthly', value: emp.salaryType === 'monthly' ? money(emp.basic + allowances) : '—' },
      { label: 'Overtime', value: `${emp.otMultiplier || 1.5}× hourly rate` }, { label: 'Paid by', value: emp.payMode === 'bank' ? `Bank ${emp.bank?.account || ''}` : 'Cash' },
    ]) }),
    card({ title: 'Documents', cls: 'span-3', flush: true, body: table({
      rows: docs, pageSize: 10, empty: emptyState({ icon: 'file', title: 'No documents' }),
      columns: [
        { key: 'type', label: 'Document' }, { key: 'number', label: 'Number' },
        { key: 'expiry', label: 'Expiry', render: (d) => fmtDate(d.expiry) },
        { key: 'state', label: 'Status', sortable: false, render: (d) => (d.expiry < today() ? badge('Expired', 'danger') : d.expiry <= soon ? badge('Expiring soon', 'warning') : badge('Valid', 'success')) },
      ],
    }) }));
}

export function render(el, { id }, query) {
  const emp = db.get('employees', id);
  if (!emp) return el.append(emptyState({ icon: 'user', title: 'Employee not found' }));
  const state = { tab: query.tab || 'overview', month: query.month || monthOf(today()) };
  const host = h('div', { class: 'stack' });
  const rerender = () => draw();
  const monthBar = () => h('div', { class: 'row' }, h('span', { class: 'muted small' }, 'Month'), monthInput(state.month, (m) => { state.month = m; draw(); }));

  const views = {
    overview: () => overview(emp),
    timings: () => card({ title: `Daily work timings · ${monthName(state.month)}`, sub: 'Scheduled vs actual. Click a day to view punches or correct it.', actions: [monthBar()], flush: true, body: timingsView(emp.id, state.month, rerender) }),
    attendance: () => card({ title: `Attendance · ${monthName(state.month)}`, actions: [monthBar()], body: registerRow(emp.id, state.month) }),
    sales: () => card({ title: `Sales performance · ${monthName(state.month)}`, sub: 'Litres and amounts from nozzles assigned in shifts, plus POS sales.', actions: [monthBar()], body: salesView(emp.id, `${state.month}-01`, monthDays(state.month).at(-1) < today() ? monthDays(state.month).at(-1) : today()) }),
    leave: () => leaveView(emp.id, rerender),
    advances: () => card({ title: 'Advances & loans', flush: true, actions: [can('payroll.prepare') && button({ label: 'Issue advance', icon: 'plus', size: 'sm', variant: 'primary', onClick: () => openAdvanceForm(emp.id, rerender) })], body: advancesTable(db.filter('advances', (a) => a.employeeId === emp.id)) }),
    payslips: () => card({ title: 'Payslips', flush: true, body: payslipsView(emp.id) }),
  };

  function draw() {
    const fresh = db.get('employees', id);
    host.replaceChildren(
      card({ body: h('div', { class: 'profile-head' },
        avatar(fresh.name, 'lg'),
        h('div', { class: 'grow' },
          h('div', { class: 'row wrap' }, h('h1', fresh.name), badge(fresh.designation, 'primary'), statusBadge(fresh.status)),
          h('div', { class: 'muted small' }, `${fresh.code} · ${fresh.department} · ${fresh.phone} · joined ${fmtDate(fresh.joinDate)}`),
          h('div', { class: 'row', style: { marginTop: '6px' } }, h('span', { class: 'small muted' }, 'Today:'), dayChip(daySummary(fresh.id, today())))),
        monthStats(fresh, monthOf(today()))) }),
      tabs({ items: TABS, active: state.tab, onChange: (k) => { state.tab = k; draw(); } }),
      views[state.tab]());
  }

  el.append(pageHeader({
    title: 'Employee profile', crumbs: h('a', { href: '#/hr/employees' }, '← Employees'),
    actions: [can('hr.edit') && button({ label: 'Edit', icon: 'edit', onClick: () => editEmployee(db.get('employees', id), () => refresh()) }),
      button({ label: 'Roster', icon: 'calendar', onClick: () => navigate('/hr/roster') })],
  }), host);
  draw();
}
