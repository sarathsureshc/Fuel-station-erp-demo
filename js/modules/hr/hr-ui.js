// Shared HR UI pieces: timesheet drawer, payslip document, leave request drawer, small pickers.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money, hours, time, date as fmtDate, monthName, amountInWords, int } from '../../core/format.js';
import { minutesOf, parseDate, toDateStr } from '../../core/time.js';
import { button, codeChip, statList, badge, avatar, CODE_LABELS } from '../../components/ui.js';
import { openDrawer, toast, printDoc } from '../../components/overlay.js';
import { timeBar, docShell } from '../../components/widgets.js';
import { form } from '../../components/form.js';
import { daySummary, timesheetFor, correctTimesheet } from '../../services/hr/timesheet.js';
import { requestLeave, leaveTypes } from '../../services/hr/leave.js';
import { activeEmployees } from '../../services/station.js';

export const empName = (id) => db.get('employees', id)?.name || '—';

export function empCell(emp, sub) {
  return h('div', { class: 'row' }, avatar(emp.name), h('div', { class: 'grow', style: { minWidth: 0 } },
    h('div', { class: 'strong ellipsis' }, emp.name), h('div', { class: 'xs muted ellipsis' }, sub ?? `${emp.designation} · ${emp.code}`)));
}

export const dayChip = (s) => h('span', { class: 'row', style: { gap: '6px' } }, codeChip(s.status), h('span', { class: 'small' }, s.status === 'NA' ? (s.upcoming ? 'Upcoming' : s.notIn ? 'Not in yet' : '—') : CODE_LABELS[s.status]));

const minsFrom = (date, iso) => Math.round((new Date(iso) - parseDate(date)) / 60000);
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${toDateStr(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function dayTimeBar(s) {
  const r = s.roster && s.roster.template !== 'Off' ? s.roster : null;
  const schedStart = r ? minutesOf(r.start) : null;
  let schedEnd = r ? minutesOf(r.end) : null;
  if (r && schedEnd <= schedStart) schedEnd += 1440;
  const base = r && schedStart >= 1080 ? 12 : 0;
  return timeBar({
    schedStart, schedEnd, base,
    actStart: s.clockIn ? minsFrom(s.date, s.clockIn) : null,
    actEnd: s.clockOut ? minsFrom(s.date, s.clockOut) : s.clockIn ? minsFrom(s.date, new Date().toISOString()) : null,
  });
}

const PUNCH_LABEL = { in: 'Clock in', breakStart: 'Break start', breakEnd: 'Break end', out: 'Clock out' };

export function openTimesheetDrawer(employeeId, dateStr, onSaved) {
  const s = daySummary(employeeId, dateStr);
  const ts = timesheetFor(employeeId, dateStr);
  const locked = db.filter('payrollRuns', (r) => r.month === dateStr.slice(0, 7) && r.status === 'paid').length > 0;
  const editable = can('attendance.edit') && !locked;
  const f = form({
    fields: [
      { key: 'inAt', label: 'Clock in', type: 'datetime-local', required: true },
      { key: 'outAt', label: 'Clock out', type: 'datetime-local', required: true },
      { key: 'breakMin', label: 'Break (minutes)', type: 'number', min: 0, max: 240 },
      { key: 'reason', label: 'Reason for correction', type: 'textarea', span: 2, required: true, hint: 'Stored in the audit log' },
    ],
    values: { inAt: toLocalInput(s.clockIn) || `${dateStr}T${s.roster?.start || '09:00'}`, outAt: toLocalInput(s.clockOut), breakMin: s.breakMin || s.roster?.breakMinutes || 0 },
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    if (v.outAt <= v.inAt) return toast('Clock out must be after clock in', 'danger');
    correctTimesheet(employeeId, dateStr, { inAt: new Date(v.inAt).toISOString(), outAt: new Date(v.outAt).toISOString(), breakMin: v.breakMin || 0, reason: v.reason });
    toast('Timesheet corrected');
    d.close();
    onSaved?.();
  };
  const body = h('div', { class: 'stack' },
    h('div', { class: 'row between' }, dayChip(s), s.corrected ? badge('Corrected', 'warning') : null, locked ? badge('Payroll paid · locked', '') : null),
    dayTimeBar(s),
    h('div', { class: 'legend' }, h('span', {}, h('span', { class: 'dot', style: { color: 'var(--text-muted)' } }), 'Scheduled'), h('span', {}, h('span', { class: 'dot', style: { color: 'var(--success)' } }), 'Worked'), h('span', {}, h('span', { class: 'dot', style: { color: 'var(--warning)' } }), 'Late'), h('span', {}, h('span', { class: 'dot', style: { color: 'var(--primary)' } }), 'Overtime')),
    statList([
      { label: 'Roster', value: s.roster ? `${s.roster.template}${s.roster.template !== 'Off' ? ` ${s.roster.start}–${s.roster.end}` : ''}` : 'Not rostered' },
      { label: 'Post', value: s.roster?.post || '—' },
      { label: 'Clock in / out', value: `${time(s.clockIn)} – ${s.clockOut ? time(s.clockOut) : s.clockIn ? 'on duty' : '—'}` },
      { label: 'Break', value: `${s.breakMin} min` },
      { label: 'Worked', value: hours(s.worked) },
      { label: 'Late', value: s.late ? `${s.late} min` : '—', tone: s.late ? 'neg' : '' },
      { label: 'Left early', value: s.early ? `${s.early} min` : '—' },
      { label: 'Overtime', value: s.ot ? hours(s.ot) : '—', tone: s.ot ? 'pos' : '' },
    ]),
    s.reason && h('div', { class: 'demo-banner small' }, h('b', 'Correction note: '), s.reason),
    ts?.punches?.length ? h('div', {}, h('h3', { style: { marginBottom: '6px' } }, 'Punches'),
      h('div', { class: 'timeline' }, ts.punches.map((p) => h('div', {}, h('span', { class: 'strong num', style: { width: '50px' } }, time(p.at)), h('span', { class: 'grow' }, PUNCH_LABEL[p.type]), badge(p.source))))) : null,
    editable && h('div', { class: 'stack tight' }, h('h3', 'Correct timesheet'), f.el));
  const d = openDrawer({
    title: empName(employeeId), sub: `Timesheet · ${fmtDate(dateStr)}`, body,
    actions: editable ? [button({ label: 'Close', onClick: () => d.close() }), button({ label: 'Save correction', variant: 'primary', icon: 'check', onClick: save })] : [],
  });
}

const line2 = (label, value) => h('tr', h('td', label), h('td', { class: 'num' }, value));

export function payslipDoc(run, l) {
  const emp = db.get('employees', l.employeeId);
  const earnings = [['Basic (earned)', l.basicEarned], ['Allowances', l.allowances], [`Overtime (${hours(l.otHours)})`, l.overtimePay],
    ...l.incentiveItems.map((i) => [i.label, i.amount]), ...l.otherEarnings.map((o) => [o.label, o.amount])].filter(([, v]) => v);
  const deductions = [['Advance recovery', l.advanceRecovery], ['Loan instalment', l.loanInstalment], ['Cash shortage', l.shortageDeduction],
    ...l.otherDeductions.map((o) => [o.label, o.amount])].filter(([, v]) => v);
  const tableOf = (title, rows, total) => h('table', h('thead', h('tr', h('th', title), h('th', { class: 'num' }, 'Amount'))),
    h('tbody', rows.map(([k, v]) => line2(k, money(v))), rows.length ? null : line2('—', money(0))),
    h('tfoot', h('tr', { class: 'total-row' }, h('td', `Total ${title.toLowerCase()}`), h('td', { class: 'num' }, money(total)))));
  return docShell({
    title: 'Payslip', number: monthName(run.month), dateStr: l.paidAt || run.approvedAt,
    body: h('div', {},
      h('table', h('tbody',
        h('tr', h('td', h('b', 'Employee')), h('td', `${emp.name} (${emp.code})`), h('td', h('b', 'Designation')), h('td', `${emp.designation} · ${emp.department}`)),
        h('tr', h('td', h('b', 'Pay type')), h('td', `${l.salaryType} · ${money(l.basic)}`), h('td', h('b', 'Payment')), h('td', `${l.payMode === 'bank' ? `Bank ${emp.bank?.account || ''}` : 'Cash'} ${l.paidRef || ''}`)),
        h('tr', h('td', h('b', 'Paid days')), h('td', `${l.paidDays} (LOP ${l.lopDays})`), h('td', h('b', 'Attendance')), h('td', `P ${l.present} · Late ${l.late} · A ${l.absent} · Leave ${l.leave} · OT ${hours(l.otHours)}`)))),
      h('div', { class: 'two' }, tableOf('Earnings', earnings, l.gross), tableOf('Deductions', deductions, l.totalDeductions)),
      h('h1', { style: { marginTop: '12px' } }, `Net pay: ${money(l.net)}`),
      h('p', h('i', amountInWords(l.net))),
      h('div', { class: 'sig' }, h('span', 'Employer'), h('span', 'Employee'))),
  });
}

export function payslipPreview(run, l) {
  const doc = payslipDoc(run, l);
  doc.classList.add('payslip-preview');
  const d = openDrawer({
    title: `Payslip · ${empName(l.employeeId)}`, sub: monthName(run.month), body: doc, wide: true,
    actions: [button({ label: 'Close', onClick: () => d.close() }), button({ label: 'Print payslip', variant: 'primary', icon: 'printer', onClick: () => printDoc(payslipDoc(run, l)) })],
  });
}

export function openLeaveRequest({ employeeId, onSaved } = {}) {
  const fields = [
    !employeeId && { key: 'employeeId', label: 'Employee', type: 'select', required: true, options: activeEmployees().map((e) => ({ value: e.id, label: e.name })) },
    { key: 'leaveTypeId', label: 'Leave type', type: 'select', required: true, options: leaveTypes().map((t) => ({ value: t.id, label: `${t.name}${t.paid ? '' : ' (unpaid)'}` })) },
    { key: 'halfDay', label: 'Half day', type: 'checkbox', checkLabel: 'Half day only' },
    { key: 'from', label: 'From', type: 'date', required: true },
    { key: 'to', label: 'To', type: 'date', required: true },
    { key: 'reason', label: 'Reason', type: 'textarea', span: 2 },
  ].filter(Boolean);
  const f = form({ fields });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    try {
      requestLeave({ ...v, employeeId: employeeId || v.employeeId, to: v.halfDay ? v.from : v.to });
      toast('Leave request submitted');
      d.close();
      onSaved?.();
    } catch (err) { toast(err.message, 'danger'); }
  };
  const d = openDrawer({ title: 'Request leave', body: f.el, actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Submit request', variant: 'primary', icon: 'check', onClick: save })] });
}

export function monthInput(value, onChange) {
  return h('input', { class: 'input', type: 'month', value, 'aria-label': 'Month', style: { width: 'auto' }, onChange: (e) => e.target.value && onChange(e.target.value) });
}

export function dateInput(value, onChange, label = 'Date') {
  return h('input', { class: 'input', type: 'date', value, 'aria-label': label, style: { width: 'auto' }, onChange: (e) => e.target.value && onChange(e.target.value) });
}

export const kv = (label, value) => h('div', {}, h('b', {}, String(value)), h('span', {}, label));
export const countText = (n, word) => `${int(n)} ${word}${n === 1 ? '' : 's'}`;
