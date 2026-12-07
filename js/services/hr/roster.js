// Roster planning: templates, week grid, edits, copy week, conflict checks, coverage.
import { db } from '../../core/db.js';
import { addDays, minutesOf, dateRange } from '../../core/time.js';
import { round2 } from '../calc.js';
import { hrSettings, rosterFor } from './timesheet.js';

export const POSTS = ['Nozzles D1–D2', 'Nozzles D3–D4', 'Shop counter', 'Forecourt supervision', 'Office'];

export function templates() {
  const base = (db.settings().shiftTemplates || []).map((t) => ({ ...t }));
  return [...base, { name: 'Office', start: '09:00', end: '17:00', breakMinutes: 60 }, { name: 'Off', start: '00:00', end: '00:00', breakMinutes: 0 }];
}
export const templateOf = (name) => templates().find((t) => t.name === name);
export const weekDates = (monday) => dateRange(monday, addDays(monday, 6));

export function shiftHoursOf(r) {
  if (!r || r.template === 'Off') return 0;
  const s = minutesOf(r.start);
  let e = minutesOf(r.end);
  if (e <= s) e += 1440;
  return round2((e - s - (r.breakMinutes || 0)) / 60);
}

export function setRoster(employeeId, date, templateName, post = '') {
  const t = templateOf(templateName);
  const data = { template: t.name, start: t.start, end: t.end, breakMinutes: t.breakMinutes, post: t.name === 'Off' ? '' : post };
  const existing = rosterFor(employeeId, date);
  return existing ? db.update('rosters', existing.id, data) : db.insert('rosters', { employeeId, date, ...data });
}

export function copyWeek(fromMonday, toMonday, employeeIds) {
  let n = 0;
  weekDates(fromMonday).forEach((date, i) => employeeIds.forEach((id) => {
    const src = rosterFor(id, date);
    if (!src) return;
    setRoster(id, addDays(toMonday, i), src.template, src.post);
    n++;
  }));
  return n;
}

// Absolute minutes from an anchor date so shifts on different days can be compared.
const span = (r, anchor) => {
  const offset = (new Date(`${r.date}T00:00:00`) - new Date(`${anchor}T00:00:00`)) / 60000;
  const s = minutesOf(r.start);
  let e = minutesOf(r.end);
  if (e <= s) e += 1440;
  return [offset + s, offset + e];
};

// Returns { byDate: { [date]: [msg] }, week: [msg], hours } for one employee and week.
export function conflicts(employeeId, monday) {
  const { minRestHours, maxWeeklyHours } = hrSettings();
  const dates = weekDates(monday);
  const byDate = {};
  const add = (d, msg) => (byDate[d] ||= []).push(msg);
  const shifts = [addDays(monday, -1), ...dates].flatMap((d) => db.filter('rosters', (r) => r.employeeId === employeeId && r.date === d && r.template !== 'Off'));
  dates.forEach((d) => { if (shifts.filter((r) => r.date === d).length > 1) add(d, 'Double booked'); });
  const ordered = shifts.map((r) => ({ r, s: span(r, monday) })).sort((a, b) => a.s[0] - b.s[0]);
  for (let i = 1; i < ordered.length; i++) {
    const rest = (ordered[i].s[0] - ordered[i - 1].s[1]) / 60;
    if (rest < 0) add(ordered[i].r.date, 'Overlaps previous shift');
    else if (rest < minRestHours) add(ordered[i].r.date, `Only ${round2(rest)}h rest (min ${minRestHours}h)`);
  }
  const hours = round2(shifts.filter((r) => dates.includes(r.date)).reduce((a, r) => a + shiftHoursOf(r), 0));
  const week = hours > maxWeeklyHours ? [`${hours}h this week exceeds ${maxWeeklyHours}h`] : [];
  return { byDate, week, hours };
}

export function coverage(date) {
  const rows = db.filter('rosters', (r) => r.date === date && r.template !== 'Off');
  return Object.fromEntries(['Morning', 'Evening', 'Night', 'Office'].map((t) => [t, rows.filter((r) => r.template === t).length]));
}
