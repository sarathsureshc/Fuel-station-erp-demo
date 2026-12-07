// HR report definitions consumed by the reports page (HR_REPORTS interface).
import { db } from '../../core/db.js';
import { money, hours, litres, time, date as fmtDate, shortDate, dayName } from '../../core/format.js';
import { dateRange, monthDays, today, addDays } from '../../core/time.js';
import { codeChip, statusBadge, badge } from '../../components/ui.js';
import { sum } from '../../components/table.js';
import { daySummary } from '../../services/hr/timesheet.js';
import { leaderboard } from '../../services/hr/performance.js';
import { balances, leaveTypeName } from '../../services/hr/leave.js';
import { advanceBalance, runTotals } from '../../services/hr/payroll.js';
import { activeEmployees } from '../../services/station.js';

const name = (id) => db.get('employees', id)?.name || '—';
const empCol = { key: 'employeeId', label: 'Employee', render: (r) => name(r.employeeId), sort: (r) => name(r.employeeId), csv: (r) => name(r.employeeId) };
const hrs = (key, label) => ({ key, label, align: 'right', render: (r) => hours(r[key]), total: (rows) => hours(sum(rows, (r) => r[key])) });
const amt = (key, label) => ({ key, label, align: 'right', render: (r) => money(r[key]), total: (rows) => money(sum(rows, (r) => r[key])) });
const summaries = (from, to) => activeEmployees().flatMap((e) => dateRange(from, to).map((d) => daySummary(e.id, d)));

export const HR_REPORTS = [
  {
    key: 'hr-roster', group: 'HR', title: 'Roster', description: 'Planned shift and post for every employee and day.', params: ['dateRange'],
    build: ({ from, to }) => {
      const rows = db.filter('rosters', (r) => r.date >= from && r.date <= to).sort((a, b) => a.date.localeCompare(b.date) || name(a.employeeId).localeCompare(name(b.employeeId)));
      return { rows, columns: [
        { key: 'date', label: 'Date', render: (r) => `${shortDate(r.date)} ${dayName(r.date)}` }, empCol,
        { key: 'template', label: 'Shift' }, { key: 'time', label: 'Time', render: (r) => (r.template === 'Off' ? '—' : `${r.start}–${r.end}`), csv: (r) => `${r.start}-${r.end}` },
        { key: 'post', label: 'Post' },
      ], summary: [{ label: 'Shifts planned', value: rows.filter((r) => r.template !== 'Off').length }, { label: 'Days off', value: rows.filter((r) => r.template === 'Off').length }] };
    },
  },
  {
    key: 'hr-timesheet', group: 'HR', title: 'Daily timesheet', description: 'Scheduled vs actual work timings with late, early and overtime.', params: ['dateRange'],
    build: ({ from, to }) => {
      const rows = summaries(from, to).filter((s) => s.clockIn || (s.roster && s.roster.template !== 'Off' && s.status !== 'NA'));
      return { rows, columns: [
        { key: 'date', label: 'Date', render: (s) => shortDate(s.date) }, empCol,
        { key: 'sched', label: 'Scheduled', render: (s) => (s.roster ? `${s.roster.start}–${s.roster.end}` : '—'), csv: (s) => (s.roster ? `${s.roster.start}-${s.roster.end}` : '') },
        { key: 'in', label: 'In', render: (s) => time(s.clockIn), csv: (s) => time(s.clockIn) },
        { key: 'out', label: 'Out', render: (s) => time(s.clockOut), csv: (s) => time(s.clockOut) },
        hrs('worked', 'Worked'), { key: 'late', label: 'Late (min)', align: 'right', total: (r) => sum(r, (s) => s.late) },
        { key: 'early', label: 'Early (min)', align: 'right' }, hrs('ot', 'OT'),
        { key: 'status', label: 'Status', render: (s) => codeChip(s.status), csv: (s) => s.status },
      ], summary: [{ label: 'Hours worked', value: hours(sum(rows, (s) => s.worked)) }, { label: 'Overtime', value: hours(sum(rows, (s) => s.ot)) }, { label: 'Late arrivals', value: rows.filter((s) => s.late).length }] };
    },
  },
  {
    key: 'hr-register', group: 'HR', title: 'Attendance register', description: 'Monthly attendance totals per employee.', params: ['month'],
    build: ({ month }) => {
      const days = monthDays(month).filter((d) => d <= today());
      const rows = activeEmployees().map((e) => {
        const s = days.map((d) => daySummary(e.id, d));
        const c = (st) => s.filter((x) => x.status === st).length;
        return { employeeId: e.id, P: c('P'), LT: c('LT'), H: c('H'), A: c('A'), L: c('L'), HOL: c('HOL'), WO: c('WO'), worked: sum(s, (x) => x.worked), ot: sum(s, (x) => x.ot) };
      });
      const n = (k, label) => ({ key: k, label, align: 'right', total: (r) => sum(r, (x) => x[k]) });
      return { rows, columns: [empCol, n('P', 'Present'), n('LT', 'Late'), n('H', 'Half'), n('A', 'Absent'), n('L', 'Leave'), n('HOL', 'Holiday'), n('WO', 'Off'), hrs('worked', 'Worked'), hrs('ot', 'OT')],
        summary: [{ label: 'Absences', value: sum(rows, (r) => r.A) }, { label: 'Late arrivals', value: sum(rows, (r) => r.LT) }, { label: 'Overtime', value: hours(sum(rows, (r) => r.ot)) }] };
    },
  },
  {
    key: 'hr-late-ot', group: 'HR', title: 'Late & overtime', description: 'Lateness and overtime hours per employee.', params: ['dateRange'],
    build: ({ from, to }) => {
      const all = summaries(from, to);
      const rows = activeEmployees().map((e) => {
        const s = all.filter((x) => x.employeeId === e.id);
        return { employeeId: e.id, lateCount: s.filter((x) => x.late).length, lateMin: sum(s, (x) => x.late), earlyMin: sum(s, (x) => x.early), ot: sum(s, (x) => x.ot), otDays: s.filter((x) => x.ot > 0).length };
      }).sort((a, b) => b.lateMin - a.lateMin);
      return { rows, columns: [empCol, { key: 'lateCount', label: 'Late days', align: 'right', total: (r) => sum(r, (x) => x.lateCount) }, { key: 'lateMin', label: 'Late minutes', align: 'right', total: (r) => sum(r, (x) => x.lateMin) }, { key: 'earlyMin', label: 'Early-out minutes', align: 'right' }, { key: 'otDays', label: 'OT days', align: 'right' }, hrs('ot', 'OT hours')] };
    },
  },
  {
    key: 'hr-leave', group: 'HR', title: 'Leave report', description: 'Leave taken and balances by type.', params: ['dateRange'],
    build: ({ from, to }) => {
      const rows = db.filter('leaveRequests', (l) => l.from <= to && l.to >= from).sort((a, b) => a.from.localeCompare(b.from));
      return { rows, columns: [empCol, { key: 'type', label: 'Type', render: (l) => leaveTypeName(l.leaveTypeId), csv: (l) => leaveTypeName(l.leaveTypeId) },
        { key: 'from', label: 'From', render: (l) => fmtDate(l.from) }, { key: 'to', label: 'To', render: (l) => fmtDate(l.to) },
        { key: 'days', label: 'Days', align: 'right', total: (r) => sum(r.filter((l) => l.status === 'approved'), (l) => l.days) },
        { key: 'status', label: 'Status', render: (l) => statusBadge(l.status), csv: (l) => l.status },
        { key: 'left', label: 'Balance left', align: 'right', render: (l) => balances(l.employeeId).find((b) => b.type.id === l.leaveTypeId)?.left ?? '—', csv: (l) => balances(l.employeeId).find((b) => b.type.id === l.leaveTypeId)?.left } ],
      summary: [{ label: 'Approved days', value: sum(rows.filter((l) => l.status === 'approved'), (l) => l.days) }, { label: 'Pending requests', value: rows.filter((l) => l.status === 'pending').length }] };
    },
  },
  {
    key: 'hr-sales', group: 'HR', title: 'Staff sales performance', description: 'Sales done by each employee: litres, amounts, transactions, sales per hour, short/excess.', params: ['dateRange'],
    build: ({ from, to }) => {
      const rows = leaderboard(from, to);
      return { rows, columns: [empCol, { key: 'shifts', label: 'Shifts', align: 'right' }, { key: 'litres', label: 'Litres', align: 'right', render: (r) => litres(r.litres), total: (x) => litres(sum(x, (r) => r.litres)) },
        amt('fuelAmount', 'Fuel sales'), amt('shopAmount', 'Shop sales'), { key: 'transactions', label: 'Txns', align: 'right', total: (x) => sum(x, (r) => r.transactions) },
        hrs('worked', 'Hours'), { key: 'perHour', label: 'Sales/hour', align: 'right', render: (r) => money(r.perHour) },
        { key: 'variance', label: 'Short/excess', align: 'right', render: (r) => (r.variance ? badge(money(r.variance, { sign: true }), r.variance < 0 ? 'danger' : 'accent') : '—'), total: (x) => money(sum(x, (r) => r.variance), { sign: true }), csv: (r) => r.variance }],
      summary: [{ label: 'Total sales', value: money(sum(rows, (r) => r.total)) }, { label: 'Top seller', value: rows[0]?.emp.name || '—' }, { label: 'Cash shortages', value: money(sum(rows, (r) => r.shortages)) }] };
    },
  },
  {
    key: 'hr-incentives', group: 'HR', title: 'Incentives', description: 'Incentives earned per rule and employee.', params: ['dateRange'],
    build: ({ from, to }) => {
      const rows = leaderboard(from, to).flatMap((r) => r.incentives.map((i) => ({ employeeId: r.employeeId, rule: i.rule.name, type: i.rule.type, amount: i.amount })));
      return { rows, columns: [empCol, { key: 'rule', label: 'Rule' }, { key: 'type', label: 'Type' }, amt('amount', 'Earned')], summary: [{ label: 'Total incentives', value: money(sum(rows, (r) => r.amount)) }] };
    },
  },
  {
    key: 'hr-salary', group: 'HR', title: 'Salary register', description: 'Monthly earnings, deductions and net pay per employee.', params: ['month'],
    build: ({ month }) => {
      const run = db.find('payrollRuns', (r) => r.month === month);
      const rows = run?.lines || [];
      return { rows, columns: [empCol, { key: 'paidDays', label: 'Paid days', align: 'right' }, amt('basicEarned', 'Basic'), amt('allowances', 'Allowances'), amt('overtimePay', 'Overtime'), amt('incentives', 'Incentives'), amt('gross', 'Gross'), amt('totalDeductions', 'Deductions'), amt('net', 'Net pay'), { key: 'payMode', label: 'Pay by' }],
        summary: run ? [{ label: 'Status', value: run.status }, { label: 'Gross', value: money(runTotals(run).gross) }, { label: 'Net pay', value: money(runTotals(run).net) }] : [{ label: 'Status', value: 'No payroll run for this month' }] };
    },
  },
  {
    key: 'hr-advances', group: 'HR', title: 'Advances & loans', description: 'Issued, recovered and outstanding balances.', params: ['dateRange'],
    build: ({ from, to }) => {
      const rows = db.filter('advances', (a) => a.date <= to && (advanceBalance(a) > 0 || a.date >= from)).map((a) => ({ ...a, recovered: a.amount - advanceBalance(a), balance: advanceBalance(a) }));
      return { rows, columns: [empCol, { key: 'date', label: 'Issued', render: (a) => fmtDate(a.date) }, { key: 'type', label: 'Type' }, { key: 'note', label: 'Purpose' }, amt('amount', 'Amount'), amt('recovered', 'Recovered'), amt('balance', 'Balance')],
        summary: [{ label: 'Outstanding', value: money(sum(rows, (r) => r.balance)) }] };
    },
  },
  {
    key: 'hr-documents', group: 'HR', title: 'Document expiry', description: 'Employee documents expiring in the selected window.', params: ['dateRange'],
    build: ({ to }) => {
      const limit = to > addDays(today(), 90) ? to : addDays(today(), 90);
      const rows = activeEmployees().flatMap((e) => (e.documents || []).map((d) => ({ employeeId: e.id, ...d }))).filter((d) => d.expiry && d.expiry <= limit).sort((a, b) => a.expiry.localeCompare(b.expiry));
      return { rows, columns: [empCol, { key: 'type', label: 'Document' }, { key: 'number', label: 'Number' }, { key: 'expiry', label: 'Expiry', render: (d) => fmtDate(d.expiry) },
        { key: 'state', label: 'Status', render: (d) => (d.expiry < today() ? badge('Expired', 'danger') : badge('Expiring', 'warning')), csv: (d) => (d.expiry < today() ? 'Expired' : 'Expiring') }],
      summary: [{ label: 'Documents due', value: rows.length }] };
    },
  },
];

