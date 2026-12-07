// Cross-module exceptions shown on the dashboard (with a next action) and as the nav count.
import { db } from '../core/db.js';
import { today, addDays, monthOf, addMonths } from '../core/time.js';
import { money, litres, pct, date as fmtDate } from '../core/format.js';
import { tankStock, reconciliation } from './tank.js';
import { customerSummary } from './credit.js';
import { daySummary, missingClockOuts, hrSettings } from './hr/timesheet.js';
import { closedUntil } from './day-close.js';
import { productName, employeeName } from './station.js';
import { isCashException } from './shift.js';

export function alerts() {
  const out = [];
  const add = (tone, icon, title, text, to, action = 'Open') => out.push({ tone, icon, title, text, to, action });
  const t = today();

  db.filter('tanks', (x) => x.active !== false).forEach((tank) => {
    const stock = tankStock(tank);
    if (stock / tank.capacity * 100 < tank.lowPct) add('danger', 'cylinder', `Tank ${tank.code} low`, `${productName(tank.productId)} at ${litres(stock)} (${Math.round(stock / tank.capacity * 100)}%). Order a delivery.`, '/purchases', `Order ${productName(tank.productId).toLowerCase()}`);
    for (let i = 1; i <= 10; i++) {
      const r = reconciliation(tank.id, addDays(t, -i));
      if (r.status === 'out') add('danger', 'droplet', `Stock variance on ${tank.code}`, `${pct(r.pct, 2)} (${litres(r.variance)}) on ${fmtDate(r.date)}. Investigate leaks or meter drift.`, `/tanks/${tank.id}`, 'Investigate');
    }
  });

  db.filter('shifts', (s) => s.status === 'pending').forEach((s) => add('warning', 'clock', `Shift ${s.number} awaiting approval`, `${s.template} shift of ${fmtDate(s.date)} is closed and needs manager approval.`, `/shifts/${s.id}`, 'Review and approve'));
  db.filter('shifts', (s) => s.status === 'closed' && s.date >= addDays(t, -2) && s.snapshot?.variance < 0 && isCashException(s.snapshot.variance))
    .forEach((s) => add('warning', 'cash', `Cash short on ${s.number}`, `Shift short by ${money(-s.snapshot.variance)}.`, `/shifts/${s.id}`, 'Review shift'));

  const pendingDays = closedUntil() < addDays(t, -1);
  if (pendingDays) add('info', 'lock', 'Day close pending', `${fmtDate(addDays(closedUntil(), 1))} is not closed yet.`, '/day-close', 'Close day');

  db.filter('customers', (c) => c.active !== false).forEach((c) => {
    const s = customerSummary(c);
    if (s.overLimit) add('danger', 'idcard', `${c.name} over credit limit`, `Outstanding ${money(s.outstanding)} vs limit ${money(c.creditLimit)}.`, `/customers/${c.id}`, 'Collect payment');
  });

  db.filter('products', (p) => p.kind !== 'fuel' && p.active !== false && p.stockQty <= p.reorderLevel)
    .forEach((p) => add('warning', 'box', `Low stock: ${p.name}`, `${p.stockQty} left (reorder at ${p.reorderLevel}).`, '/inventory', 'Reorder'));

  hrAlerts(add, t);
  const order = { danger: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}

function hrAlerts(add, t) {
  const staff = db.filter('employees', (e) => e.status !== 'resigned');
  const day = staff.map((e) => daySummary(e.id, t));
  const late = day.filter((d) => d.status === 'LT');
  const absent = day.filter((d) => d.notIn);
  if (late.length) add('warning', 'clock', `${late.length} late today`, late.map((d) => `${employeeName(d.employeeId)} (+${d.late} min)`).join(', '), '/hr/attendance', 'View attendance');
  if (absent.length) add('danger', 'user', `${absent.length} not clocked in`, absent.map((d) => employeeName(d.employeeId)).join(', '), '/hr/attendance', 'View attendance');
  missingClockOuts().forEach((ts) => add('warning', 'clock', 'Missing clock-out', `${employeeName(ts.employeeId)} on ${fmtDate(ts.date)}. Correct the timesheet.`, '/hr/attendance', 'Fix timesheet'));
  const pending = db.filter('leaveRequests', (l) => l.status === 'pending');
  if (pending.length) add('info', 'plane', `${pending.length} leave request${pending.length > 1 ? 's' : ''} pending`, pending.map((l) => employeeName(l.employeeId)).join(', '), '/hr/leave', 'Review leave');
  staff.forEach((e) => (e.documents || []).filter((d) => d.expiry && d.expiry <= addDays(t, 60))
    .forEach((d) => add(d.expiry < t ? 'danger' : 'warning', 'file', `${d.type} expiring`, `${e.name}: ${d.number} expires ${fmtDate(d.expiry)}.`, `/hr/employees/${e.id}`, 'View employee')));
  const prev = addMonths(monthOf(t), -1);
  const run = db.find('payrollRuns', (r) => r.month === prev);
  if (Number(t.slice(8)) > hrSettings().payrollDay && (!run || run.status !== 'paid')) add('warning', 'wallet', 'Payroll not paid', `Payroll for ${prev} is ${run ? run.status : 'not started'}.`, '/hr/payroll', 'Open payroll');
}
