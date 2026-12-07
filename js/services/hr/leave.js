// Leave management: balances per type and year, requests, approval workflow.
import { db } from '../../core/db.js';
import { daysBetween, dateRange, today } from '../../core/time.js';
import { round2 } from '../calc.js';

export const leaveTypes = () => db.all('leaveTypes');
export const leaveTypeName = (id) => db.get('leaveTypes', id)?.name || '—';
export const requestsOf = (employeeId) => db.filter('leaveRequests', (l) => l.employeeId === employeeId)
  .sort((a, b) => b.from.localeCompare(a.from));

const inYear = (l, year) => l.from.slice(0, 4) === String(year);
const sumDays = (rows) => round2(rows.reduce((s, l) => s + l.days, 0));

export function balances(employeeId, year = today().slice(0, 4)) {
  const reqs = db.filter('leaveRequests', (l) => l.employeeId === employeeId && inYear(l, year));
  return leaveTypes().map((t) => {
    const mine = reqs.filter((l) => l.leaveTypeId === t.id);
    const used = sumDays(mine.filter((l) => l.status === 'approved'));
    const pending = sumDays(mine.filter((l) => l.status === 'pending'));
    return { type: t, quota: t.yearlyQuota, used, pending, left: round2(t.yearlyQuota - used - pending) };
  });
}

export const leaveDays = (from, to, halfDay) => (halfDay ? 0.5 : daysBetween(from, to) + 1);

export function requestLeave({ employeeId, leaveTypeId, from, to, halfDay = false, reason = '' }) {
  if (!employeeId || !leaveTypeId) throw new Error('Choose an employee and leave type');
  if (to < from) throw new Error('End date must be on or after the start date');
  const days = leaveDays(from, to, halfDay);
  const type = db.get('leaveTypes', leaveTypeId);
  const bal = balances(employeeId, from.slice(0, 4)).find((b) => b.type.id === leaveTypeId);
  if (type.paid && bal && days > bal.left) throw new Error(`Only ${bal.left} day(s) of ${type.name} left. Use unpaid leave instead.`);
  const overlap = db.find('leaveRequests', (l) => l.employeeId === employeeId && ['pending', 'approved'].includes(l.status) && l.from <= to && l.to >= from);
  if (overlap) throw new Error('Overlaps an existing leave request');
  return db.insert('leaveRequests', { employeeId, leaveTypeId, from, to, days, halfDay, reason, status: 'pending', decidedBy: null, decidedAt: null, note: '' });
}

export function decideLeave(id, status, note = '') {
  const req = db.get('leaveRequests', id);
  if (req.status !== 'pending') throw new Error('Request already decided');
  return db.update('leaveRequests', id, { status, note, decidedBy: db.meta().session, decidedAt: new Date().toISOString() }, status === 'approved' ? 'approve' : 'update');
}

export function cancelLeave(id) {
  return db.update('leaveRequests', id, { status: 'cancelled' });
}

// Approved/pending leave touching a month, expanded to individual dates.
export function leaveDatesInRange(from, to) {
  return db.filter('leaveRequests', (l) => ['approved', 'pending'].includes(l.status) && l.from <= to && l.to >= from)
    .flatMap((l) => dateRange(l.from > from ? l.from : from, l.to < to ? l.to : to).map((date) => ({ date, req: l })));
}
