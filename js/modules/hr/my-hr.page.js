// My HR: self-service for the signed-in staff member — roster, timings, sales, leave, advances, payslips.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { currentUser } from '../../core/auth.js';
import { money, hours, shortDate, dayName, monthName } from '../../core/format.js';
import { today, monthOf, startOfWeek, addDays, dateRange, monthDays } from '../../core/time.js';
import { pageHeader, card, kpi, tabs, avatar, badge, emptyState } from '../../components/ui.js';
import { daySummary, rosterFor, leaveOn } from '../../services/hr/timesheet.js';
import { employeeSeries, incentivesFor } from '../../services/hr/performance.js';
import { balances } from '../../services/hr/leave.js';
import { advanceBalance } from '../../services/hr/payroll.js';
import { dayChip } from './hr-ui.js';
import { timingsView, salesView, leaveView, advancesTable, payslipsView } from './profile-tabs.js';
import { shiftCell } from './roster.page.js';

const TABS = [{ key: 'overview', label: 'Overview' }, { key: 'timesheet', label: 'My timesheet' }, { key: 'sales', label: 'My sales' }, { key: 'leave', label: 'Leave' }, { key: 'advances', label: 'Advances' }, { key: 'payslips', label: 'Payslips' }];

function rosterStrip(emp) {
  const dates = dateRange(startOfWeek(today()), addDays(startOfWeek(today()), 13));
  return h('div', { class: 'my-roster' }, dates.map((d) => h('div', { class: ['my-day', d === today() && 'today'] },
    h('div', { class: 'xs muted' }, `${dayName(d)} ${shortDate(d)}`),
    shiftCell(rosterFor(emp.id, d), { leave: Boolean(leaveOn(emp.id, d)) }))));
}

function overview(emp) {
  const month = monthOf(today());
  const days = monthDays(month).filter((d) => d <= today()).map((d) => daySummary(emp.id, d));
  const series = employeeSeries(emp.id, `${month}-01`, today());
  const todaySales = series.at(-1);
  const annual = balances(emp.id).find((b) => b.type.paid);
  const incentive = incentivesFor(emp, series).reduce((a, i) => a + i.amount, 0);
  const owed = db.filter('advances', (a) => a.employeeId === emp.id).reduce((a, x) => a + advanceBalance(x), 0);
  return h('div', { class: 'stack' },
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Hours this month', value: hours(days.reduce((a, s) => a + s.worked, 0)), icon: 'clock' }),
      kpi({ label: 'Overtime this month', value: hours(days.reduce((a, s) => a + s.ot, 0)), icon: 'zap', tone: 'info' }),
      kpi({ label: 'My sales today', value: money(todaySales?.total || 0), icon: 'receipt', tone: 'success' }),
      kpi({ label: 'My sales this month', value: money(series.reduce((a, d) => a + d.total, 0), { compact: true }), icon: 'trending' }),
      kpi({ label: 'Incentive earned', value: money(incentive), icon: 'award', tone: 'accent' }),
      kpi({ label: `${annual?.type.name || 'Leave'} left`, value: `${annual?.left ?? 0} days`, icon: 'plane' })),
    card({ title: 'My roster · this week & next', body: rosterStrip(emp) }),
    owed > 0 ? h('div', { class: 'demo-banner' }, `Outstanding advance/loan balance: ${money(owed)} — recovered through payroll.`) : null);
}

export function render(el, _p, query) {
  const user = currentUser();
  const emp = user?.employeeId ? db.get('employees', user.employeeId) : null;
  if (!emp) {
    return el.append(pageHeader({ title: 'My HR' }), card({ body: emptyState({ icon: 'user', title: 'No employee record linked', text: `${user?.name || 'This user'} is not on the staff list, so there is no roster, timesheet or payslip. Switch to a staff user (e.g. James Carter) from the user menu to try self-service.` }) }));
  }
  const state = { tab: query.tab || 'overview', month: monthOf(today()) };
  const host = h('div', { class: 'stack' });
  const draw = () => {
    const body = {
      overview: () => overview(emp),
      timesheet: () => card({ title: `My daily timings · ${monthName(state.month)}`, flush: true, body: timingsView(emp.id, state.month, draw) }),
      sales: () => card({ title: `My sales · ${monthName(state.month)}`, body: salesView(emp.id, `${state.month}-01`, today()) }),
      leave: () => leaveView(emp.id, draw, true),
      advances: () => card({ title: 'My advances & loans', flush: true, body: advancesTable(db.filter('advances', (a) => a.employeeId === emp.id)) }),
      payslips: () => card({ title: 'My payslips', sub: 'Click a payslip to view or print it.', flush: true, body: payslipsView(emp.id) }),
    }[state.tab]();
    host.replaceChildren(tabs({ items: TABS, active: state.tab, onChange: (k) => { state.tab = k; draw(); } }), body);
  };
  el.append(
    pageHeader({ title: `Hi, ${emp.name.split(' ')[0]}`, crumbs: 'My HR', desc: h('span', { class: 'row' }, avatar(emp.name), `${emp.designation} · ${emp.code} · today`, dayChip(daySummary(emp.id, today()))),
      actions: [h('a', { class: 'btn btn-primary', href: '#/time-clock' }, 'Open time clock'), badge('Self-service', 'info')] }),
    host);
  draw();
}
