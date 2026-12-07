// Seed HR: rotating weekly rosters, realistic punches, leave, holidays and advances.
import { sid } from './random.js';
import { addDays, dateRange, weekday, daysBetween, at, today as todayStr } from '../core/time.js';

const TEMPLATES = {
  Morning: { start: '06:00', end: '14:00', breakMinutes: 30 },
  Evening: { start: '14:00', end: '22:00', breakMinutes: 30 },
  Night: { start: '22:00', end: '06:00', breakMinutes: 30 },
  Office: { start: '09:00', end: '17:00', breakMinutes: 60 },
};
const ATTENDANT_OFF = [1, 2, 3, 4, 5, 6]; // James Mon … Tom Sat

export function buildRosters(people, from, to) {
  const e = people.employees;
  const [daniel, priya, marcus, sofia, omar] = e;
  const att = e.slice(5, 11);
  const peter = e[11];
  const pairs = [[att[0], att[1]], [att[2], att[3]], [att[4], att[5]]];
  const anchor = '2024-01-01'; // a Monday
  const rows = [];
  const add = (emp, date, template, post) => {
    const t = TEMPLATES[template] || { start: '00:00', end: '00:00', breakMinutes: 0 };
    rows.push({ id: sid('ros'), employeeId: emp.id, date, template, start: t.start, end: t.end, breakMinutes: t.breakMinutes, post });
  };
  dateRange(from, to).forEach((date) => {
    const w = Math.floor(daysBetween(anchor, date) / 7);
    const wd = weekday(date);
    const shiftOf = { Morning: pairs[w % 3], Evening: pairs[(w + 1) % 3], Night: pairs[(w + 2) % 3] };
    const offIdx = ATTENDANT_OFF.indexOf(wd);
    const offEmp = offIdx >= 0 ? att[offIdx] : null;
    Object.entries(shiftOf).forEach(([template, pair]) => pair.forEach((emp, i) => {
      const post = i === 0 ? 'Nozzles D1–D2' : 'Nozzles D3–D4';
      if (emp === offEmp) {
        add(emp, date, 'Off', '');
        add(peter, date, template, post);
      } else add(emp, date, template, post);
    }));
    if (!offEmp) add(peter, date, 'Off', '');
    const sofiaShift = w % 2 === 0 ? 'Morning' : 'Evening';
    const omarShift = w % 2 === 0 ? 'Evening' : 'Morning';
    if (wd === 0) { add(sofia, date, 'Off', ''); add(marcus, date, sofiaShift, 'Shop counter'); } else add(sofia, date, sofiaShift, 'Shop counter');
    if (wd === 1) { add(omar, date, 'Off', ''); add(marcus, date, omarShift, 'Shop counter'); } else add(omar, date, omarShift, 'Shop counter');
    if (wd !== 0 && wd !== 1) add(marcus, date, wd === 6 ? 'Off' : 'Office', wd === 6 ? '' : 'Forecourt supervision');
    add(daniel, date, wd === 0 ? 'Off' : 'Office', wd === 0 ? '' : 'Office');
    add(priya, date, wd === 0 || wd === 6 ? 'Off' : 'Office', wd === 0 || wd === 6 ? '' : 'Office');
  });
  return rows;
}

const shiftMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const plus = (date, mins) => {
  const d = new Date(at(date, '00:00'));
  d.setMinutes(d.getMinutes() + mins);
  return d.toISOString();
};

// Returns { leaveRequests, holidays, advances, absences: Set("empId|date"), timesheets }
export function buildHrEvents(people, users, rnd, hrStart) {
  const today = todayStr();
  const e = people.employees;
  const managerUser = users.find((u) => u.role === 'manager');
  const lt = Object.fromEntries(people.leaveTypes.map((t) => [t.name, t]));
  const leave = (emp, type, from, to, status, reason, note = '') => ({
    id: sid('lvr'), createdAt: `${addDays(from, -6)}T09:00:00.000Z`, employeeId: emp.id, leaveTypeId: lt[type].id, from, to,
    days: daysBetween(from, to) + 1, halfDay: false, reason, status, decidedBy: status === 'pending' ? null : managerUser.id,
    decidedAt: status === 'pending' ? null : `${addDays(from, -4)}T10:00:00.000Z`, note,
  });
  const leaveRequests = [
    leave(e[6], 'Annual leave', addDays(today, -20), addDays(today, -18), 'approved', 'Family wedding'),
    leave(e[9], 'Sick leave', addDays(today, -8), addDays(today, -8), 'approved', 'Fever'),
    leave(e[10], 'Casual leave', addDays(today, -3), addDays(today, -3), 'rejected', 'Personal work', 'Short staffed that day'),
    leave(e[7], 'Annual leave', addDays(today, 10), addDays(today, 12), 'pending', 'Visiting parents'),
    leave(e[3], 'Casual leave', addDays(today, 4), addDays(today, 4), 'pending', 'Bank appointment'),
  ];
  const holidays = [
    { id: sid('hol'), name: 'Founders Day', date: addDays(today, -14) },
    { id: sid('hol'), name: 'Harvest Festival', date: addDays(today, 20) },
  ];
  const advances = [
    { id: sid('adv'), employeeId: e[5].id, date: addDays(hrStart, 6), type: 'advance', amount: 3000, instalment: 3000, note: 'Medical bill', recoveries: [] },
    { id: sid('adv'), employeeId: e[10].id, date: addDays(hrStart, -40), type: 'loan', amount: 24000, instalment: 4000, note: 'Motorbike repair', recoveries: [] },
    { id: sid('adv'), employeeId: e[7].id, date: addDays(today, -10), type: 'advance', amount: 4000, instalment: 4000, note: 'School fees', recoveries: [] },
  ];
  const absences = new Set([`${e[5].id}|${addDays(today, -12)}`, `${e[8].id}|${addDays(today, -5)}`, `${e[11].id}|${addDays(today, -24)}`]);
  return { leaveRequests, holidays, advances, absences };
}

export function isOut(empId, date, ev) {
  if (ev.absences.has(`${empId}|${date}`)) return true;
  return ev.leaveRequests.some((l) => l.status === 'approved' && l.employeeId === empId && l.from <= date && l.to >= date);
}

// Punches for every worked roster entry up to "now".
export function buildTimesheets(rosters, ev, rnd, { lateTodayEmpId, forgotEmpId }) {
  const now = new Date();
  const today = todayStr();
  const out = [];
  rosters.forEach((r) => {
    if (r.template === 'Off' || r.date > today || isOut(r.employeeId, r.date, ev)) return;
    const start = shiftMinutes(r.start);
    let end = shiftMinutes(r.end);
    if (end <= start) end += 1440;
    if (new Date(plus(r.date, start)) > now) return;
    const roll = rnd.next();
    let inOff = roll < 0.84 ? rnd.int(-9, 4) : roll < 0.97 ? rnd.int(12, 28) : rnd.int(35, 50);
    if (r.date === today && r.employeeId === lateTodayEmpId) inOff = 14;
    const r2 = rnd.next();
    const outOff = r2 < 0.7 ? rnd.int(0, 12) : r2 < 0.9 ? rnd.int(45, 110) : rnd.int(-6, 0);
    const bStart = start + rnd.int(190, 240);
    const bLen = r.breakMinutes + rnd.int(-4, 6);
    const punches = [{ type: 'in', at: plus(r.date, start + inOff), source: 'kiosk' }];
    if (new Date(plus(r.date, bStart)) < now) punches.push({ type: 'breakStart', at: plus(r.date, bStart), source: 'kiosk' });
    if (new Date(plus(r.date, bStart + bLen)) < now) punches.push({ type: 'breakEnd', at: plus(r.date, bStart + bLen), source: 'kiosk' });
    if (new Date(plus(r.date, end + outOff)) < now) punches.push({ type: 'out', at: plus(r.date, end + outOff), source: r.post.startsWith('Nozzles') ? 'shift' : 'kiosk' });
    out.push({ id: sid('tms'), createdAt: punches[0].at, updatedAt: punches.at(-1).at, employeeId: r.employeeId, date: r.date, punches, corrected: false, reason: '' });
  });
  // One manager correction and one missing clock-out for the story.
  const yesterday = addDays(today, -1);
  const fix = out.find((t) => t.date === addDays(today, -6) && t.punches.length === 4);
  if (fix) Object.assign(fix, { corrected: true, reason: 'Kiosk was offline, times confirmed by supervisor' });
  const forgot = out.find((t) => t.date === yesterday && t.employeeId === forgotEmpId && t.punches.length === 4);
  if (forgot) forgot.punches.pop();
  return out;
}
