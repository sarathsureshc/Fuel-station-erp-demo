// Display formatting. Always format through these helpers (uses station settings).
import { db } from './db.js';

const settings = () => db.settings();
const nf = (min, max) => new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
const NF0 = nf(0, 0);
const NF2 = nf(2, 2);
const NF1 = nf(0, 1);

export const currencySymbol = () => settings().currency || '$';

export function money(n, { sign = false, compact = false } = {}) {
  const v = Number(n) || 0;
  const cur = currencySymbol();
  const abs = Math.abs(v);
  const body = !compact ? NF2.format(abs) : abs >= 1000 ? compactNum(abs) : NF0.format(abs);
  const prefix = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  return `${prefix}${cur}${body}`;
}

function compactNum(abs) {
  if (abs >= 1e6) return `${nf(0, 2).format(abs / 1e6)}M`;
  return `${nf(0, 1).format(abs / 1e3)}k`;
}

export const qty = (n, unit = '') => `${NF2.format(Number(n) || 0)}${unit ? ` ${unit}` : ''}`;
export const litres = (n, { compact = false } = {}) => {
  const v = Number(n) || 0;
  const unit = settings().volumeUnit || 'L';
  return `${compact && Math.abs(v) >= 10000 ? compactNum(Math.abs(v)) : NF0.format(v)} ${unit}`;
};
export const int = (n) => NF0.format(Number(n) || 0);
export const dec = (n) => NF2.format(Number(n) || 0);
export const pct = (n, digits = 1) => `${(Number(n) || 0).toFixed(digits)}%`;
export const hours = (n) => `${NF1.format(Number(n) || 0)} h`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function date(s) {
  if (!s) return '—';
  const d = s.length > 10 ? new Date(s) : new Date(`${s}T00:00:00`);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function shortDate(s) {
  const d = new Date(`${s.slice(0, 10)}T00:00:00`);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export const dayName = (s) => DAYS[new Date(`${s}T00:00:00`).getDay()];
export function time(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export const dateTime = (iso) => (iso ? `${date(iso)}, ${time(iso)}` : '—');
export function monthName(month) {
  const [y, m] = month.split('-').map(Number);
  return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`;
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${words(n % 100)}` : ''}`;
  if (n < 1e6) return `${words(Math.floor(n / 1000))} Thousand${n % 1000 ? ` ${words(n % 1000)}` : ''}`;
  return `${words(Math.floor(n / 1e6))} Million${n % 1e6 ? ` ${words(n % 1e6)}` : ''}`;
}

export function amountInWords(n) {
  const whole = Math.floor(Math.abs(n));
  const cents = Math.round((Math.abs(n) - whole) * 100);
  return `${words(whole) || 'Zero'}${cents ? ` and ${cents}/100` : ''} only`;
}
