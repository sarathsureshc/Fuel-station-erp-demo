// Demo login: pick a user tile, enter the 4-digit PIN (shown as a demo hint).
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { login, ROLE_LABELS, homeFor, currentUser } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { avatar } from '../../components/ui.js';
import { pinPad } from '../../components/widgets.js';
import { toast } from '../../components/overlay.js';

const FEATURES = [
  'Shift management with meter readings & cash settlement',
  'Fast POS for fuel, shop and fleet credit',
  'Wet-stock control: dips, deliveries, variance alerts',
  'HRMS: rosters, time clock, leave & staff sales',
  'Payroll with overtime, incentives & payslips',
  'Credit accounts, purchasing, cash & bank, 20+ reports',
];

export function render(el) {
  if (currentUser()) return navigate(homeFor(currentUser()));
  const users = db.all('users').filter((u) => u.active !== false);
  let selected = users[1] || users[0];
  const tiles = h('div', { class: 'user-tiles' });
  const hint = h('p', { class: 'small muted' });
  const drawTiles = () => {
    tiles.replaceChildren(...users.map((u) => h('button', { class: ['user-tile', u.id === selected.id && 'active'], onClick: () => { selected = u; drawTiles(); } },
      avatar(u.name), h('span', { class: 'grow' }, h('div', { class: 'strong small' }, u.name), h('div', { class: 'xs muted' }, ROLE_LABELS[u.role])))));
    hint.replaceChildren('Demo PIN for ', h('b', selected.name), ': ', h('span', { class: 'kbd' }, selected.pin));
  };
  drawTiles();
  const pad = pinPad({
    onComplete: (pin) => {
      if (login(selected.id, pin)) {
        toast(`Welcome back, ${selected.name.split(' ')[0]}`);
        navigate(homeFor(selected));
      } else toast('Incorrect PIN', 'danger');
    },
  });
  const st = db.settings();
  el.append(h('div', { class: 'splash' }, h('div', { class: 'login-card' },
    h('div', { class: 'login-hero' },
      h('div', { class: 'brand' }, h('span', { class: 'brand-logo' }, icon('fuel', 18)),
        h('div', {}, h('div', { class: 'brand-name' }, 'Fuel', h('span', 'Desk')), h('div', { class: 'brand-sub' }, 'Fuel Station ERP'))),
      h('h1', { style: { fontSize: '28px', lineHeight: 1.18, letterSpacing: '-0.03em' } }, 'Run your whole fuel station from one screen.'),
      h('ul', FEATURES.map((f) => h('li', icon('checkCircle', 16), f))),
      h('div', { class: 'xs hero-foot' }, `${st.stationName} · demo data runs entirely in your browser`)),
    h('div', { class: 'login-form' },
      h('div', {}, h('h2', { style: { fontSize: '20px' } }, 'Sign in'), h('p', { class: 'muted small' }, 'Choose a demo user. Each role sees a different experience.')),
      tiles, hint, pad,
      h('a', { class: 'btn btn-secondary', href: '#/time-clock' }, icon('clock', 16), 'Open staff time clock')))));
}
