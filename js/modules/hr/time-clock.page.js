// Time clock kiosk (full screen): staff enter their PIN to clock in, take breaks and clock out.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { currentUser, homeFor } from '../../core/auth.js';
import { hours, time, date as fmtDate } from '../../core/format.js';
import { today, minutesOf, parseDate } from '../../core/time.js';
import { avatar } from '../../components/ui.js';
import { pinPad } from '../../components/widgets.js';
import { clockState, allowedActions, punch, rosterFor, daySummary, openTimesheet } from '../../services/hr/timesheet.js';

const ACTIONS = {
  in: { label: 'Clock in', icon: 'play', variant: 'success' },
  breakStart: { label: 'Start break', icon: 'coffee', variant: 'secondary' },
  breakEnd: { label: 'End break', icon: 'play', variant: 'accent' },
  out: { label: 'Clock out', icon: 'stop', variant: 'danger' },
};
const STATE_TEXT = { out: 'Not clocked in', in: 'On duty', break: 'On break' };

function message(emp, type) {
  const now = new Date();
  const r = rosterFor(emp.id, today());
  if (type === 'in') {
    if (!r || r.template === 'Off') return `Clocked in at ${time(now.toISOString())} · not rostered today (counts as overtime)`;
    const diff = Math.round((now - parseDate(today())) / 60000 - minutesOf(r.start));
    return `Clocked in at ${time(now.toISOString())} · ${diff > 0 ? `${diff} min late` : `${-diff} min early`} for ${r.template} ${r.start}`;
  }
  if (type === 'out') {
    const ts = db.filter('timesheets', (t) => t.employeeId === emp.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const s = ts ? daySummary(emp.id, ts.date) : null;
    return `Clocked out at ${time(now.toISOString())}${s ? ` · worked ${hours(s.worked)}${s.ot ? `, overtime ${hours(s.ot)}` : ''}` : ''}. Have a good rest!`;
  }
  return type === 'breakStart' ? `Break started at ${time(now.toISOString())}. Enjoy!` : `Welcome back · break ended at ${time(now.toISOString())}`;
}

export function render(el) {
  const clock = h('div', { class: 'clock-big' });
  const dateLine = h('div', { class: 'kiosk-date' });
  const stage = h('div', { class: 'kiosk-stage' });
  let resetTimer = null;
  const tick = () => {
    if (!document.body.contains(clock)) return clearInterval(timer);
    const now = new Date();
    clock.textContent = now.toLocaleTimeString('en-GB');
    dateLine.textContent = fmtDate(today());
  };
  const timer = setInterval(tick, 1000);

  const later = (fn, ms) => { clearTimeout(resetTimer); resetTimer = setTimeout(fn, ms); };

  function showPin(error) {
    const demo = db.all('employees').filter((e) => e.status !== 'resigned').slice(5, 8);
    stage.replaceChildren(
      h('p', { class: 'kiosk-hint' }, error || 'Enter your 4-digit staff PIN'),
      pinPad({ dark: true, onComplete: (pin) => {
        const emp = db.find('employees', (e) => e.pin === pin && e.status !== 'resigned');
        if (!emp) return showPin('PIN not recognised — try again');
        showEmployee(emp);
      } }),
      h('p', { class: 'kiosk-demo' }, 'Demo PINs: ', demo.map((e) => `${e.name.split(' ')[0]} ${e.pin}`).join(' · ')));
  }

  function showEmployee(emp) {
    const state = clockState(emp.id);
    const r = rosterFor(emp.id, today());
    const open = openTimesheet(emp.id);
    const since = open?.punches.at(-1);
    stage.replaceChildren(
      h('div', { class: 'kiosk-emp' }, avatar(emp.name, 'lg'), h('div', {},
        h('div', { class: 'kiosk-name' }, emp.name), h('div', { class: 'kiosk-sub' }, `${emp.designation} · ${emp.code}`))),
      h('div', { class: 'kiosk-info' },
        h('div', {}, h('span', 'Today'), h('b', r && r.template !== 'Off' ? `${r.template} ${r.start}–${r.end}` : 'Not rostered')),
        h('div', {}, h('span', 'Post'), h('b', r?.post || '—')),
        h('div', {}, h('span', 'Status'), h('b', `${STATE_TEXT[state]}${since ? ` since ${time(since.at)}` : ''}`))),
      h('div', { class: 'kiosk-actions' }, allowedActions(state).map((type) => h('button', {
        class: `btn btn-${ACTIONS[type].variant}`, onClick: () => doPunch(emp, type),
      }, icon(ACTIONS[type].icon, 20), ACTIONS[type].label)),
      h('button', { class: 'btn btn-ghost kiosk-cancel', onClick: () => showPin() }, 'Cancel')));
    later(() => showPin(), 15000);
  }

  function doPunch(emp, type) {
    try {
      punch(emp.id, type, new Date().toISOString(), 'kiosk');
      stage.replaceChildren(h('div', { class: 'kiosk-done' }, h('div', { class: 'kiosk-check' }, icon('checkCircle', 56)),
        h('div', { class: 'kiosk-name' }, emp.name.split(' ')[0]), h('p', message(emp, type))));
    } catch (err) {
      stage.replaceChildren(h('div', { class: 'kiosk-done' }, h('p', err.message)));
    }
    later(() => showPin(), 4000);
  }

  const user = currentUser();
  el.append(h('div', { class: 'splash' }, h('div', { class: 'kiosk' },
    h('div', { class: 'brand', style: { padding: 0, justifyContent: 'center' } }, h('span', { class: 'brand-logo' }, icon('clock', 18)),
      h('div', { class: 'brand-name' }, 'Staff ', h('span', 'Time Clock'))),
    h('div', {}, clock, dateLine),
    stage,
    h('a', { class: 'kiosk-back', href: `#${user ? homeFor(user) : '/login'}` }, icon('chevronLeft', 16), user ? 'Back to FuelDesk' : 'Sign in to FuelDesk'))));
  document.title = 'Time Clock · FuelDesk';
  tick();
  showPin();
}
