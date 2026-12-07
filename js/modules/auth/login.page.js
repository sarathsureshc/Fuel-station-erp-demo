// Demo sign-in: pick a user, enter the 4-digit PIN (shown as a demo hint). Today's pump prices sit in the header.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { login, ROLE_LABELS, homeFor, currentUser } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { money, date as fmtDate } from '../../core/format.js';
import { today } from '../../core/time.js';
import { avatar, fuelColor } from '../../components/ui.js';
import { pinPad } from '../../components/widgets.js';
import { toast } from '../../components/overlay.js';
import { fuels, priceAt } from '../../services/station.js';

const ROLE_HINT = {
  admin: 'Everything, including setup',
  manager: 'Approvals, stock, staff, reports',
  cashier: 'Point of sale and shifts',
  accountant: 'Money, credit and reports',
  staff: 'Own roster, attendance, payslips',
};

function userList(users, getSelected, onPick) {
  const list = h('div', { class: 'signin-users', role: 'radiogroup', 'aria-label': 'Demo user' });
  const draw = () => list.replaceChildren(...users.map((u) => {
    const on = u.id === getSelected().id;
    return h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), class: ['signin-user', on && 'active'], onClick: () => { onPick(u); draw(); } },
      avatar(u.name),
      h('span', { class: 'grow' }, h('span', { class: 'signin-name' }, u.name), h('span', { class: 'signin-role' }, `${ROLE_LABELS[u.role]}: ${ROLE_HINT[u.role] || ''}`)));
  }));
  draw();
  return list;
}

export function render(el) {
  if (currentUser()) return navigate(homeFor(currentUser()));
  const users = db.all('users').filter((u) => u.active !== false);
  let selected = users[1] || users[0];
  const hint = h('p', { class: 'small muted signin-hint' });
  const drawHint = () => hint.replaceChildren('Demo PIN for ', h('b', selected.name.split(' ')[0]), ': ', h('span', { class: 'kbd' }, selected.pin));
  const pad = pinPad({
    onComplete: (pin) => {
      if (login(selected.id, pin)) navigate(homeFor(selected));
      else toast('That PIN is not right. Check the demo PIN below.', 'danger');
    },
  });
  drawHint();
  const st = db.settings();
  el.append(h('div', { class: 'splash' }, h('main', { class: 'signin' },
    h('header', { class: 'signin-head' },
      h('div', { class: 'row' }, h('span', { class: 'brand-logo' }, icon('fuel', 17)),
        h('div', {}, h('div', { class: 'signin-brand' }, 'FuelDesk'), h('div', { class: 'xs muted' }, `${st.stationName}, ${fmtDate(today())}`))),
      h('div', { class: 'price-board', 'aria-label': 'Pump prices today' }, fuels().map((p) => h('span', {},
        h('span', { class: 'dot', style: { color: fuelColor(p) } }), p.name, h('b', money(priceAt(p.id))))))),
    h('div', { class: 'signin-body' },
      h('section', {}, h('h1', 'Sign in'), h('p', { class: 'small muted' }, 'Choose who you are. Each role sees only the screens it needs.'),
        userList(users, () => selected, (u) => { selected = u; drawHint(); })),
      h('section', { class: 'signin-pin', 'aria-label': 'PIN entry' }, h('h2', 'Enter your PIN'), pad, hint)),
    h('footer', { class: 'signin-foot' },
      h('span', { class: 'xs muted' }, 'Demo data is stored only in this browser.'),
      h('a', { class: 'btn btn-secondary btn-sm', href: '#/time-clock' }, icon('clock', 16), 'Staff time clock')))));
}
