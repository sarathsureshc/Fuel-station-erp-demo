// Payroll run: review attendance, earnings and deductions per employee, adjust, approve, pay, payslips.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh } from '../../core/router.js';
import { money, hours, monthName, dateTime } from '../../core/format.js';
import { pageHeader, card, button, kpi, statusBadge, emptyState, badge } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { openDrawer, confirm, toast, printDoc } from '../../components/overlay.js';
import { toCSV, download } from '../../core/csv.js';
import { recalcRun, approveRun, payRun, setAdjustments, runTotals } from '../../services/hr/payroll.js';
import { empName, empCell, payslipPreview, payslipDoc } from './hr-ui.js';

const STEPS = ['Attendance', 'Earnings', 'Deductions', 'Review & approve', 'Pay & payslips'];
const m = (k) => (l) => money(l[k]);
const tot = (k) => (rows) => money(sum(rows, (l) => l[k]));

const VIEWS = {
  0: [
    { key: 'paidDays', label: 'Paid days', align: 'right', total: (r) => sum(r, (l) => l.paidDays) },
    { key: 'present', label: 'Present', align: 'right' }, { key: 'late', label: 'Late', align: 'right' },
    { key: 'absent', label: 'Absent', align: 'right', render: (l) => (l.absent ? h('span', { class: 'neg strong' }, l.absent) : '—') },
    { key: 'leave', label: 'Leave', align: 'right' }, { key: 'lopDays', label: 'LOP days', align: 'right', render: (l) => (l.lopDays ? h('span', { class: 'neg' }, l.lopDays) : '—') },
    { key: 'workedHours', label: 'Worked', align: 'right', render: (l) => hours(l.workedHours), total: (r) => hours(sum(r, (l) => l.workedHours)) },
    { key: 'otHours', label: 'Overtime', align: 'right', render: (l) => hours(l.otHours), total: (r) => hours(sum(r, (l) => l.otHours)) },
  ],
  1: [
    { key: 'basicEarned', label: 'Basic earned', align: 'right', render: m('basicEarned'), total: tot('basicEarned') },
    { key: 'allowances', label: 'Allowances', align: 'right', render: m('allowances'), total: tot('allowances') },
    { key: 'overtimePay', label: 'Overtime pay', align: 'right', render: (l) => h('span', { title: `${hours(l.otHours)} × ${money(l.hourlyRate)}` }, money(l.overtimePay)), total: tot('overtimePay') },
    { key: 'incentives', label: 'Incentives', align: 'right', render: (l) => h('span', { title: l.incentiveItems.map((i) => `${i.label}: ${money(i.amount)}`).join('\n') }, money(l.incentives)), total: tot('incentives') },
    { key: 'other', label: 'Other', align: 'right', sort: (l) => sum(l.otherEarnings, (o) => o.amount), render: (l) => money(sum(l.otherEarnings, (o) => o.amount)) },
    { key: 'gross', label: 'Gross', align: 'right', render: (l) => h('b', money(l.gross)), total: tot('gross') },
  ],
  2: [
    { key: 'advanceRecovery', label: 'Advance', align: 'right', render: m('advanceRecovery'), total: tot('advanceRecovery') },
    { key: 'loanInstalment', label: 'Loan', align: 'right', render: m('loanInstalment'), total: tot('loanInstalment') },
    { key: 'shortages', label: 'Cash short (month)', align: 'right', render: m('shortages'), total: tot('shortages') },
    { key: 'shortageDeduction', label: 'Shortage deducted', align: 'right', render: m('shortageDeduction'), total: tot('shortageDeduction') },
    { key: 'other', label: 'Other', align: 'right', sort: (l) => sum(l.otherDeductions, (o) => o.amount), render: (l) => money(sum(l.otherDeductions, (o) => o.amount)) },
    { key: 'totalDeductions', label: 'Total deductions', align: 'right', render: (l) => h('b', money(l.totalDeductions)), total: tot('totalDeductions') },
  ],
  3: [
    { key: 'gross', label: 'Gross', align: 'right', render: m('gross'), total: tot('gross') },
    { key: 'totalDeductions', label: 'Deductions', align: 'right', render: m('totalDeductions'), total: tot('totalDeductions') },
    { key: 'net', label: 'Net pay', align: 'right', render: (l) => h('b', money(l.net)), total: tot('net') },
    { key: 'payMode', label: 'Pay by', render: (l) => badge(l.payMode === 'bank' ? 'Bank' : 'Cash', l.payMode === 'bank' ? 'primary' : '') },
  ],
};
VIEWS[4] = [...VIEWS[3], { key: 'paidAt', label: 'Paid', render: (l) => (l.paidAt ? badge(l.paidRef || 'Paid', 'success') : badge('Unpaid', 'warning')) }];

function adjustmentRows(list) {
  const rows = [...list, { label: '', amount: null }, { label: '', amount: null }].slice(0, Math.max(3, list.length + 1));
  return rows.map((r) => ({ label: h('input', { class: 'input', placeholder: 'Description', value: r.label, 'aria-label': 'Description' }), amount: h('input', { class: 'input num', type: 'number', step: 'any', placeholder: '0.00', value: r.amount ?? '', 'aria-label': 'Amount' }) }));
}

function openAdjust(run, line) {
  const earn = adjustmentRows(line.otherEarnings);
  const ded = adjustmentRows(line.otherDeductions);
  const read = (rows) => rows.map((r) => ({ label: r.label.value.trim(), amount: Number(r.amount.value) })).filter((r) => r.label && r.amount > 0);
  const block = (title, rows) => h('div', { class: 'stack tight' }, h('h3', title), rows.map((r) => h('div', { class: 'adj-row' }, r.label, r.amount)));
  const d = openDrawer({
    title: `Adjust · ${empName(line.employeeId)}`, sub: `${monthName(run.month)} · e.g. bonus, uniform, fine`,
    body: h('div', { class: 'stack' }, block('Other earnings', earn), block('Other deductions', ded)),
    actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Save adjustments', variant: 'primary', icon: 'check', onClick: () => {
      setAdjustments(run.id, line.employeeId, { otherEarnings: read(earn), otherDeductions: read(ded) });
      toast('Adjustments saved');
      d.close();
      refresh();
    } })],
  });
}

const act = (fn, msg) => async () => {
  try { await fn(); toast(msg); refresh(); } catch (err) { if (err.message !== 'Cancelled') toast(err.message, 'danger'); }
};

export function render(el, { id }) {
  const run = db.get('payrollRuns', id);
  if (!run) return el.append(emptyState({ icon: 'wallet', title: 'Payroll run not found' }));
  const stage = { draft: 3, approved: 4, paid: 5 }[run.status];
  let view = Math.min(stage, 4);
  const t = runTotals(run);
  const host = h('div');
  const stepHost = h('div');
  const draft = run.status === 'draft';
  const nameCol = { key: 'name', label: 'Employee', sort: (l) => empName(l.employeeId), render: (l) => empCell(db.get('employees', l.employeeId), `${db.get('employees', l.employeeId).designation} · ${l.salaryType}`), csv: (l) => empName(l.employeeId) };
  const actionCol = { key: 'act', label: '', sortable: false, render: (l) => h('div', { class: 'row' },
    draft && can('payroll.prepare') && button({ label: 'Adjust', size: 'sm', variant: 'ghost', icon: 'edit', onClick: (e) => { e.stopPropagation(); openAdjust(run, l); } }),
    button({ label: 'Payslip', size: 'sm', variant: 'ghost', icon: 'eye', onClick: (e) => { e.stopPropagation(); payslipPreview(run, l); } })) };

  const draw = () => {
    stepHost.replaceChildren(h('div', { class: 'step-tabs' }, STEPS.map((s, i) => h('button', { class: ['step-tab', i === view && 'active', i < stage && 'done'], onClick: () => { view = i; draw(); } }, h('span', { class: 'n' }, i < stage ? '✓' : i + 1), s))));
    host.replaceChildren(table({ columns: [nameCol, ...VIEWS[view], actionCol], rows: run.lines, pageSize: 50, sortKey: 'name', sortDir: 'asc', onRowClick: (l) => payslipPreview(run, l) }));
  };
  const registerCsv = () => download(`salary-register_${run.month}.csv`, toCSV([nameCol, ...VIEWS[0], ...VIEWS[1], ...VIEWS[2], ...VIEWS[4].slice(2)].map((c) => ({ label: c.label, csv: c.csv || ((l) => (c.key === 'other' ? '' : l[c.key])) })), run.lines));
  const printAll = () => printDoc(h('div', {}, run.lines.map((l) => h('div', { style: { pageBreakAfter: 'always' } }, payslipDoc(run, l)))));

  el.append(
    pageHeader({
      title: `Payroll · ${monthName(run.month)}`, crumbs: h('a', { href: '#/hr/payroll' }, '← Payroll runs'),
      desc: h('span', { class: 'row' }, statusBadge(run.status), run.approvedAt ? h('span', { class: 'small muted' }, `Approved ${dateTime(run.approvedAt)}`) : null, run.paidAt ? h('span', { class: 'small muted' }, `· Paid ${dateTime(run.paidAt)}`) : null),
      actions: [
        button({ label: 'Salary register', icon: 'download', onClick: registerCsv }),
        run.status !== 'draft' && button({ label: 'Print payslips', icon: 'printer', onClick: printAll }),
        draft && can('payroll.prepare') && button({ label: 'Recalculate', icon: 'refresh', onClick: act(() => recalcRun(run.id), 'Payroll recalculated from latest attendance') }),
        draft && can('payroll.approve') && button({ label: 'Approve payroll', icon: 'check', variant: 'primary', onClick: act(async () => {
          if (!(await confirm({ title: 'Approve payroll?', message: `Net pay ${money(t.net)} for ${run.lines.length} employees. Lines will be locked.`, okLabel: 'Approve' }))) throw new Error('Cancelled');
          approveRun(run.id);
        }, 'Payroll approved') }),
        run.status === 'approved' && can('payroll.pay') && button({ label: 'Mark as paid', icon: 'wallet', variant: 'success', onClick: act(async () => {
          if (!(await confirm({ title: 'Pay salaries?', message: `Records bank transfers and cash payments totalling ${money(t.net)}, and recovers advances/loans.`, okLabel: 'Pay now' }))) throw new Error('Cancelled');
          payRun(run.id);
        }, 'Salaries paid — payslips ready') }),
      ],
    }),
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Gross pay', value: money(t.gross), icon: 'wallet' }),
      kpi({ label: 'Overtime', value: money(t.overtimePay), icon: 'clock', tone: 'info' }),
      kpi({ label: 'Incentives', value: money(t.incentives), icon: 'award', tone: 'success' }),
      kpi({ label: 'Deductions', value: money(t.totalDeductions), icon: 'minus', tone: 'danger' }),
      kpi({ label: 'Net pay', value: money(t.net), icon: 'cash', tone: 'accent' })),
    card({ title: 'Employees', sub: draft ? 'Draft — review each step, adjust where needed, then approve.' : 'Locked. Click a row for the payslip.', flush: true, body: [stepHost, host] }));
  draw();
}
