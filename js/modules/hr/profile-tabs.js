// Per-employee HR views reused by the employee profile and My HR.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money, hours, time, date as fmtDate, shortDate, dayName, litres, monthName } from '../../core/format.js';
import { monthDays, today } from '../../core/time.js';
import { card, badge, statusBadge, codeChip, emptyState, button, statList, fuelColor } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { barChart } from '../../components/chart.js';
import { daySummary } from '../../services/hr/timesheet.js';
import { employeeSeries } from '../../services/hr/performance.js';
import { balances, requestsOf, leaveTypeName, cancelLeave } from '../../services/hr/leave.js';
import { advanceBalance, payslipsOf } from '../../services/hr/payroll.js';
import { fuels } from '../../services/station.js';
import { openTimesheetDrawer, dayTimeBar, payslipPreview, openLeaveRequest, dayChip } from './hr-ui.js';

export function timingsView(employeeId, month, onChange) {
  const days = monthDays(month).filter((d) => d <= today());
  const rows = days.map((d) => daySummary(employeeId, d)).reverse();
  return table({
    pageSize: 31, rows, onRowClick: (s) => openTimesheetDrawer(employeeId, s.date, onChange),
    columns: [
      { key: 'date', label: 'Date', render: (s) => h('div', {}, h('div', { class: 'strong' }, shortDate(s.date)), h('div', { class: 'xs muted' }, dayName(s.date))) },
      { key: 'roster', label: 'Roster', sortable: false, render: (s) => (s.roster && s.roster.template !== 'Off' ? h('div', {}, h('div', s.roster.template), h('div', { class: 'xs muted' }, `${s.roster.start}–${s.roster.end}`)) : h('span', { class: 'muted' }, 'Off')) },
      { key: 'clockIn', label: 'In', render: (s) => time(s.clockIn) },
      { key: 'clockOut', label: 'Out', render: (s) => (s.clockIn && !s.clockOut ? badge(s.date === today() ? 'On duty' : 'Missing', s.date === today() ? 'success' : 'danger') : time(s.clockOut)) },
      { key: 'bar', label: 'Timeline', sortable: false, width: '230px', render: (s) => h('div', { style: { minWidth: '200px' } }, dayTimeBar(s)) },
      { key: 'worked', label: 'Worked', align: 'right', render: (s) => (s.worked ? hours(s.worked) : '—'), total: (r) => hours(sum(r, (s) => s.worked)) },
      { key: 'late', label: 'Late', align: 'right', render: (s) => (s.late ? h('span', { class: 'neg' }, `${s.late}m`) : '—'), total: (r) => `${sum(r, (s) => s.late)}m` },
      { key: 'ot', label: 'OT', align: 'right', render: (s) => (s.ot ? h('span', { class: 'pos' }, hours(s.ot)) : '—'), total: (r) => hours(sum(r, (s) => s.ot)) },
      { key: 'status', label: 'Status', render: (s) => h('span', { class: 'row' }, dayChip(s), s.corrected ? badge('Corrected', 'warning') : null) },
    ],
  });
}

export function registerRow(employeeId, month) {
  const sums = monthDays(month).map((d) => daySummary(employeeId, d));
  const count = (st) => sums.filter((s) => s.status === st).length;
  return h('div', { class: 'stack' },
    h('div', { class: 'register-strip' }, sums.map((s) => h('button', { class: 'reg-day', title: `${fmtDate(s.date)}`, onClick: () => openTimesheetDrawer(employeeId, s.date) },
      h('span', { class: 'xs muted' }, s.date.slice(8)), codeChip(s.status)))),
    statList([
      { label: 'Present', value: count('P') + count('LT') }, { label: 'Late arrivals', value: count('LT'), tone: count('LT') ? 'neg' : '' },
      { label: 'Half days', value: count('H') }, { label: 'Absent', value: count('A'), tone: count('A') ? 'neg' : '' },
      { label: 'Leave', value: count('L') }, { label: 'Holidays', value: count('HOL') }, { label: 'Weekly off', value: count('WO') },
      { label: 'Overtime', value: hours(sums.reduce((a, s) => a + s.ot, 0)) },
    ]));
}

export function salesView(employeeId, from, to) {
  const series = employeeSeries(employeeId, from, to);
  const worked = series.filter((d) => d.shifts > 0);
  if (!worked.length) return emptyState({ icon: 'award', title: 'No sales in this period', text: 'Sales appear once the employee works a shift.' });
  const fl = fuels();
  const chart = barChart({
    labels: series.map((d) => shortDate(d.date)), fmt: (v) => money(v, { compact: true }), ariaLabel: 'Daily sales',
    series: [{ name: 'Fuel', color: 'var(--primary)', values: series.map((d) => d.fuelAmount) }, { name: 'Shop', color: 'var(--accent)', values: series.map((d) => d.shopAmount) }],
  });
  const tbl = table({
    rows: [...worked].reverse(), pageSize: 31,
    columns: [
      { key: 'date', label: 'Date', render: (d) => `${shortDate(d.date)} · ${dayName(d.date)}` },
      ...fl.map((p) => ({ key: p.id, label: p.code, align: 'right', sort: (d) => d.litresByProduct[p.id] || 0, render: (d) => (d.litresByProduct[p.id] ? litres(d.litresByProduct[p.id]) : '—'), total: (r) => litres(sum(r, (d) => d.litresByProduct[p.id] || 0)) })),
      { key: 'fuelAmount', label: 'Fuel', align: 'right', render: (d) => money(d.fuelAmount), total: (r) => money(sum(r, (d) => d.fuelAmount)) },
      { key: 'shopAmount', label: 'Shop', align: 'right', render: (d) => money(d.shopAmount), total: (r) => money(sum(r, (d) => d.shopAmount)) },
      { key: 'transactions', label: 'Txns', align: 'right', total: (r) => sum(r, (d) => d.transactions) },
      { key: 'worked', label: 'Hours', align: 'right', render: (d) => hours(d.worked), total: (r) => hours(sum(r, (d) => d.worked)) },
      { key: 'perHour', label: 'Sales / hour', align: 'right', render: (d) => money(d.perHour) },
      { key: 'variance', label: 'Cash +/−', align: 'right', render: (d) => varianceBadge(d.variance), total: (r) => varianceBadge(sum(r, (d) => d.variance)) },
    ],
  });
  return h('div', { class: 'stack' }, chart, tbl);
}

export const varianceBadge = (v) => (Math.abs(v) < 0.005 ? h('span', { class: 'muted' }, '—') : badge(money(v, { sign: true }), v < 0 ? 'danger' : 'accent'));

export function fuelMiniBars(litresByProduct, maxLitres) {
  return h('div', { class: 'fuel-bars' }, fuels().map((p) => {
    const v = litresByProduct[p.id] || 0;
    return h('div', { class: 'fuel-bar', title: `${p.name}: ${litres(v)}` },
      h('span', { class: 'xs muted' }, p.code),
      h('div', { class: 'bar grow' }, h('span', { style: { width: `${maxLitres ? (v / maxLitres) * 100 : 0}%`, background: fuelColor(p) } })),
      h('span', { class: 'xs num' }, litres(v, { compact: true })));
  }));
}

export function leaveView(employeeId, onChange, selfService = false) {
  const bal = balances(employeeId);
  const reqs = requestsOf(employeeId);
  return h('div', { class: 'stack' },
    h('div', { class: 'grid kpis' }, bal.map((b) => h('div', { class: 'card kpi' }, h('div', { class: 'grow' },
      h('div', { class: 'kpi-label' }, b.type.name), h('div', { class: 'kpi-value' }, `${b.left}`, h('span', { class: 'small muted' }, ` / ${b.quota} days left`)),
      h('div', { class: 'bar', style: { marginTop: '8px' } }, h('span', { style: { width: `${Math.min(100, ((b.used + b.pending) / (b.quota || 1)) * 100)}%`, background: b.type.paid ? 'var(--info)' : 'var(--text-muted)' } })),
      h('div', { class: 'xs muted', style: { marginTop: '4px' } }, `Used ${b.used} · Pending ${b.pending}`))))),
    card({
      title: 'Leave requests', flush: true,
      actions: [button({ label: 'Request leave', icon: 'plus', variant: 'primary', size: 'sm', onClick: () => openLeaveRequest({ employeeId, onSaved: onChange }) })],
      body: table({
        rows: reqs, sortKey: 'from',
        empty: emptyState({ icon: 'plane', title: 'No leave requests yet' }),
        columns: [
          { key: 'leaveTypeId', label: 'Type', render: (l) => leaveTypeName(l.leaveTypeId) },
          { key: 'from', label: 'Dates', render: (l) => (l.from === l.to ? fmtDate(l.from) : `${fmtDate(l.from)} → ${fmtDate(l.to)}`) },
          { key: 'days', label: 'Days', align: 'right' },
          { key: 'reason', label: 'Reason' },
          { key: 'status', label: 'Status', render: (l) => h('span', { class: 'row' }, statusBadge(l.status), l.note ? h('span', { class: 'xs muted' }, l.note) : null) },
          { key: 'act', label: '', sortable: false, render: (l) => (l.status === 'pending' && (selfService || can('leave.approve')) ? button({ label: 'Cancel', size: 'sm', variant: 'ghost', onClick: (e) => { e.stopPropagation(); cancelLeave(l.id); onChange?.(); } }) : null) },
        ],
      }),
    }));
}

export function advancesTable(rows, { showEmployee = false } = {}) {
  return table({
    rows, sortKey: 'date', empty: emptyState({ icon: 'cash', title: 'No advances or loans' }),
    columns: [
      showEmployee && { key: 'employeeId', label: 'Employee', render: (a) => db.get('employees', a.employeeId)?.name, sort: (a) => db.get('employees', a.employeeId)?.name },
      { key: 'date', label: 'Issued', render: (a) => fmtDate(a.date) },
      { key: 'type', label: 'Type', render: (a) => badge(a.type === 'loan' ? 'Loan' : 'Advance', a.type === 'loan' ? 'primary' : 'info') },
      { key: 'note', label: 'Purpose' },
      { key: 'amount', label: 'Amount', align: 'right', render: (a) => money(a.amount), total: (r) => money(sum(r, (a) => a.amount)) },
      { key: 'instalment', label: 'Instalment', align: 'right', render: (a) => (a.type === 'loan' ? money(a.instalment) : 'Full') },
      { key: 'recovered', label: 'Recovered', align: 'right', sort: (a) => a.amount - advanceBalance(a), render: (a) => h('span', { title: (a.recoveries || []).map((r) => `${r.month}: ${money(r.amount)}`).join('\n') }, money(a.amount - advanceBalance(a))), total: (r) => money(sum(r, (a) => a.amount - advanceBalance(a))) },
      { key: 'balance', label: 'Balance', align: 'right', sort: advanceBalance, render: (a) => h('span', { class: advanceBalance(a) > 0 ? 'strong' : 'muted' }, money(advanceBalance(a))), total: (r) => money(sum(r, advanceBalance)) },
      { key: 'state', label: 'Status', sortable: false, render: (a) => (advanceBalance(a) > 0 ? badge('Open', 'warning') : badge('Settled', 'success')) },
    ].filter(Boolean),
  });
}

export function payslipsView(employeeId) {
  const list = payslipsOf(employeeId);
  return table({
    rows: list.map((x) => ({ ...x, month: x.run.month })), sortKey: 'month',
    empty: emptyState({ icon: 'wallet', title: 'No payslips yet', text: 'Payslips appear after a payroll run is approved.' }),
    onRowClick: (x) => payslipPreview(x.run, x.line),
    columns: [
      { key: 'month', label: 'Month', render: (x) => monthName(x.month) },
      { key: 'paid', label: 'Paid days', align: 'right', render: (x) => x.line.paidDays },
      { key: 'gross', label: 'Gross', align: 'right', render: (x) => money(x.line.gross) },
      { key: 'ded', label: 'Deductions', align: 'right', render: (x) => money(x.line.totalDeductions) },
      { key: 'net', label: 'Net pay', align: 'right', render: (x) => h('b', money(x.line.net)) },
      { key: 'status', label: 'Status', render: (x) => statusBadge(x.run.status) },
      { key: 'view', label: '', sortable: false, render: () => button({ label: 'View', icon: 'eye', size: 'sm', variant: 'ghost' }) },
    ],
  });
}
