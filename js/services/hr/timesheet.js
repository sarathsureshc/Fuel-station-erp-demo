// Time & attendance: punches (clock in/out/breaks), roster lookup and the derived daily summary.
import { db } from '../../core/db.js';
import { dateOf, addDays, minutesOf, parseDate, today } from '../../core/time.js';
import { workedHours, lateMinutes, earlyMinutes, overtimeHours, round2 } from '../calc.js';

export const hrSettings = () => ({ graceMin: 10, otMultiplier: 1.5, maxWeeklyHours: 48, workingDays: 26, minRestHours: 8, shortagePolicy: 'capped', shortageCapPct: 10, payrollDay: 5, ...db.settings().hr });

export const rosterFor = (employeeId, date) => db.find('rosters', (r) => r.employeeId === employeeId && r.date === date);
export const timesheetFor = (employeeId, date) => db.find('timesheets', (t) => t.employeeId === employeeId && t.date === date);
export const holidayOn = (date) => db.find('holidays', (h) => h.date === date);
export const leaveOn = (employeeId, date) => db.find('leaveRequests', (l) => l.employeeId === employeeId && l.status === 'approved' && l.from <= date && l.to >= date);

// Minutes since midnight of `date` (can exceed 1440 for overnight shifts).
const minsFrom = (date, iso) => Math.round((new Date(iso) - parseDate(date)) / 60000);

// Open timesheet = has an 'in' without a later 'out'. Used so night-shift clock-outs land on the right day.
export function openTimesheet(employeeId) {
  return db.filter('timesheets', (t) => t.employeeId === employeeId)
    .filter((t) => t.punches.length && t.punches.at(-1).type !== 'out')
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

export function clockState(employeeId) {
  const ts = openTimesheet(employeeId);
  if (!ts) return 'out';
  return ts.punches.at(-1).type === 'breakStart' ? 'break' : 'in';
}

export const allowedActions = (state) => ({ out: ['in'], in: ['breakStart', 'out'], break: ['breakEnd'] }[state]);

// type: in | breakStart | breakEnd | out
export function punch(employeeId, type, at = new Date().toISOString(), source = 'kiosk', { onlyIfOut = false, onlyIfIn = false } = {}) {
  const state = clockState(employeeId);
  if (onlyIfOut && state !== 'out') return null;
  if (onlyIfIn && state === 'out') return null;
  if (!allowedActions(state).includes(type)) throw new Error(`Cannot ${type} while ${state === 'in' ? 'clocked in' : state === 'break' ? 'on break' : 'clocked out'}`);
  const entry = { type, at, source };
  if (type === 'in') {
    const date = dateOf(at);
    const existing = timesheetFor(employeeId, date);
    if (existing) return db.update('timesheets', existing.id, { punches: [...existing.punches, entry] });
    return db.insert('timesheets', { employeeId, date, punches: [entry], corrected: false, reason: '' });
  }
  const ts = openTimesheet(employeeId);
  return db.update('timesheets', ts.id, { punches: [...ts.punches, entry] });
}

// Manager correction: replace punches with explicit in/out + break minutes.
export function correctTimesheet(employeeId, date, { inAt, outAt, breakMin = 0, reason }) {
  const punches = [{ type: 'in', at: inAt, source: 'manual' }];
  if (breakMin > 0) {
    const mid = new Date((new Date(inAt).getTime() + new Date(outAt).getTime()) / 2);
    punches.push({ type: 'breakStart', at: mid.toISOString(), source: 'manual' }, { type: 'breakEnd', at: new Date(mid.getTime() + breakMin * 60000).toISOString(), source: 'manual' });
  }
  if (outAt) punches.push({ type: 'out', at: outAt, source: 'manual' });
  const existing = timesheetFor(employeeId, date);
  const data = { punches, corrected: true, reason, correctedBy: db.meta().session };
  return existing ? db.update('timesheets', existing.id, data) : db.insert('timesheets', { employeeId, date, ...data });
}

function breakMinutes(punches) {
  let total = 0;
  let start = null;
  punches.forEach((p) => {
    if (p.type === 'breakStart') start = new Date(p.at);
    if (p.type === 'breakEnd' && start) { total += (new Date(p.at) - start) / 60000; start = null; }
  });
  return Math.round(total);
}

function schedule(roster) {
  if (!roster || roster.template === 'Off') return null;
  const start = minutesOf(roster.start);
  let end = minutesOf(roster.end);
  if (end <= start) end += 1440;
  return { start, end, hours: round2((end - start - (roster.breakMinutes || 0)) / 60) };
}

// The single source of truth for a person's day.
export function daySummary(employeeId, date) {
  const emp = db.get('employees', employeeId);
  const roster = rosterFor(employeeId, date);
  const sched = schedule(roster);
  const ts = timesheetFor(employeeId, date);
  const base = { employeeId, date, roster, scheduledHours: sched?.hours || 0, clockIn: null, clockOut: null, breakMin: 0, worked: 0, late: 0, early: 0, ot: 0, corrected: Boolean(ts?.corrected), reason: ts?.reason || '', open: false };
  if (!emp || date < emp.joinDate || (emp.exitDate && date > emp.exitDate)) return { ...base, status: 'NA' };
  const holiday = holidayOn(date);
  const ins = ts?.punches.filter((p) => p.type === 'in') || [];
  if (ins.length) {
    const clockIn = ins[0].at;
    const outs = ts.punches.filter((p) => p.type === 'out');
    const clockOut = outs.length && ts.punches.at(-1).type === 'out' ? outs.at(-1).at : null;
    const inMin = minsFrom(date, clockIn);
    const outMin = clockOut ? minsFrom(date, clockOut) : null;
    const breakMin = breakMinutes(ts.punches);
    const worked = outMin === null ? 0 : workedHours(inMin, outMin, breakMin);
    const { graceMin } = hrSettings();
    const late = sched ? lateMinutes(inMin, sched.start, graceMin) : 0;
    const early = sched && outMin !== null ? earlyMinutes(outMin, sched.end) : 0;
    const ot = !sched || holiday ? worked : overtimeHours(worked, sched.hours);
    const half = clockOut && sched && worked < sched.hours / 2;
    const status = half ? 'H' : late ? 'LT' : 'P';
    return { ...base, clockIn, clockOut, breakMin, worked, late, early, ot, status, open: !clockOut, holiday: Boolean(holiday) };
  }
  if (leaveOn(employeeId, date)) return { ...base, status: 'L', leave: leaveOn(employeeId, date) };
  if (holiday) return { ...base, status: 'HOL', holidayName: holiday.name };
  if (!sched) return { ...base, status: 'WO' };
  const now = new Date();
  const startAt = new Date(parseDate(date).getTime() + sched.start * 60000);
  if (date > today() || (date === today() && now < startAt)) return { ...base, status: 'NA', upcoming: true };
  if (date === today() && now < new Date(startAt.getTime() + 4 * 3600000)) return { ...base, status: 'NA', notIn: true };
  return { ...base, status: 'A' };
}

export function missingClockOuts() {
  return db.filter('timesheets', (t) => t.date < addDays(today(), 0) && t.punches.length && t.punches.at(-1).type !== 'out' && t.date < today());
}

// Paid-day weight per status for payroll.
export const PAID_WEIGHT = { P: 1, LT: 1, H: 0.5, L: 1, HOL: 1, WO: 1, A: 0, NA: 0 };
