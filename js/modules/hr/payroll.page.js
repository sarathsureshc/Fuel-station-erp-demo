// Payroll runs list: one run per month, draft → approved → paid.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { money, int, monthName, date as fmtDate } from '../../core/format.js';
import { today, monthOf, addMonths } from '../../core/time.js';
import { pageHeader, card, button, kpi, statusBadge, emptyState, stepper } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { openModal, toast } from '../../components/overlay.js';
import { createRun, runTotals } from '../../services/hr/payroll.js';
import { hrSettings } from '../../services/hr/timesheet.js';
import { monthInput } from './hr-ui.js';

function startRun() {
  let month = addMonths(monthOf(today()), -1);
  const used = new Set(db.all('payrollRuns').map((r) => r.month));
  if (used.has(month)) month = addMonths(month, -1);
  const body = h('div', { class: 'stack' },
    h('p', { class: 'muted' }, 'FuelDesk reads attendance, overtime, approved leave, staff sales incentives, cash shortages and advance/loan instalments for the month and builds a draft you can review.'),
    h('div', { class: 'field' }, h('label', 'Payroll month'), monthInput(month, (m) => { month = m; })));
  const m = openModal({
    title: 'Run payroll', body,
    actions: [button({ label: 'Cancel', onClick: () => m.close() }), button({ label: 'Build draft', variant: 'primary', icon: 'play', onClick: () => {
      try {
        const run = createRun(month);
        toast(`Draft payroll for ${monthName(month)} created`);
        m.close();
        navigate(`/hr/payroll/${run.id}`);
      } catch (err) { toast(err.message, 'danger'); }
    } })],
  });
}

export function render(el) {
  const runs = [...db.all('payrollRuns')].sort((a, b) => b.month.localeCompare(a.month));
  const withTotals = runs.map((r) => ({ ...r, totals: runTotals(r) }));
  const paid = withTotals.filter((r) => r.status === 'paid');
  const year = today().slice(0, 4);
  const last = withTotals[0];
  el.append(
    pageHeader({
      title: 'Payroll', crumbs: 'HR', desc: 'Salary management: attendance-based pay, overtime, incentives, deductions and payslips.',
      actions: [can('payroll.prepare') && button({ label: 'Run payroll', icon: 'play', variant: 'primary', onClick: startRun })],
    }),
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Last payroll (net)', value: last ? money(last.totals.net) : '—', hint: last ? `${monthName(last.month)} · ${last.status}` : '', icon: 'wallet', tone: 'accent' }),
      kpi({ label: `Paid in ${year}`, value: money(paid.filter((r) => r.month.startsWith(year)).reduce((a, r) => a + r.totals.net, 0)), icon: 'checkCircle', tone: 'success' }),
      kpi({ label: 'Overtime paid (last run)', value: last ? money(last.totals.overtimePay) : '—', icon: 'clock' }),
      kpi({ label: 'Incentives (last run)', value: last ? money(last.totals.incentives) : '—', icon: 'award', tone: 'info' })),
    card({ body: h('div', { class: 'row between wrap' }, stepper(['Attendance', 'Earnings', 'Deductions', 'Review & approve', 'Pay & payslips'], 5),
      h('span', { class: 'small muted' }, `Working days/month: ${hrSettings().workingDays} · OT ${hrSettings().otMultiplier}× · shortage policy: ${hrSettings().shortagePolicy}`)) }),
    card({
      title: 'Payroll runs', flush: true,
      body: table({
        rows: withTotals, sortKey: 'month', onRowClick: (r) => navigate(`/hr/payroll/${r.id}`),
        empty: emptyState({ icon: 'wallet', title: 'No payroll runs yet', text: 'Run payroll for a completed month to get started.' }),
        columns: [
          { key: 'month', label: 'Month', render: (r) => h('b', monthName(r.month)) },
          { key: 'employees', label: 'Employees', align: 'right', render: (r) => int(r.lines.length) },
          { key: 'gross', label: 'Gross', align: 'right', sort: (r) => r.totals.gross, render: (r) => money(r.totals.gross) },
          { key: 'ded', label: 'Deductions', align: 'right', sort: (r) => r.totals.totalDeductions, render: (r) => money(r.totals.totalDeductions) },
          { key: 'net', label: 'Net pay', align: 'right', sort: (r) => r.totals.net, render: (r) => h('b', money(r.totals.net)) },
          { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
          { key: 'paidAt', label: 'Paid on', render: (r) => (r.paidAt ? fmtDate(r.paidAt) : '—') },
        ],
      }),
    }));
}
