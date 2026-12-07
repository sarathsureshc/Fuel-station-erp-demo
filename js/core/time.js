// Date helpers working on local business dates (YYYY-MM-DD strings).
const pad = (n) => String(n).padStart(2, '0');

export const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateStr(new Date());
export const parseDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s, n) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const dateOf = (iso) => toDateStr(new Date(iso));
export const monthOf = (s) => s.slice(0, 7);
export const weekday = (s) => parseDate(s).getDay(); // 0 = Sunday
export const isWeekend = (s) => [0, 6].includes(weekday(s));

export function dateRange(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function monthDays(month) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return dateRange(`${month}-01`, `${month}-${pad(last)}`);
}

export const addMonths = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export function startOfWeek(s) {
  const wd = weekday(s);
  return addDays(s, wd === 0 ? -6 : 1 - wd); // Monday
}

// Build an ISO timestamp from a business date and an HH:mm time (+ optional day offset).
export function at(dateStr, hhmm, dayOffset = 0) {
  const d = parseDate(addDays(dateStr, dayOffset));
  const [hh, mm] = hhmm.split(':').map(Number);
  d.setHours(hh, mm, 0, 0);
  return d.toISOString();
}

export const minutesOf = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const hhmm = (iso) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const nowIso = () => new Date().toISOString();
