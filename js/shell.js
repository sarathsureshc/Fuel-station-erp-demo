// App shell: sidebar navigation, topbar (shift status, search, theme, alerts, user menu).
import { h, icon } from './core/dom.js';
import { db } from './core/db.js';
import { can, currentUser, logout, switchUser, ROLE_LABELS, homeFor } from './core/auth.js';
import { navigate } from './core/router.js';
import { ROUTES } from './routes.js';
import { avatar, badge } from './components/ui.js';
import { currentShift } from './services/shift.js';
import { alerts } from './services/alerts.js';
import { openSearch } from './components/search.js';
import { applyTheme, toggleTheme } from './theme.js';

let els = null;

export function buildShell(root) {
  const app = h('div', { class: 'app' });
  const sidebar = h('aside', { class: 'sidebar', 'aria-label': 'Main navigation' });
  const topbar = h('div', { class: 'topbar' });
  const content = h('main', { class: 'content', id: 'content', tabindex: '-1' });
  const scrim = h('div', { class: 'scrim', onClick: () => app.classList.remove('expanded') });
  app.append(sidebar, h('div', { class: 'main' }, topbar, content), scrim);
  root.replaceChildren(app);
  els = { app, sidebar, topbar, content };
  return content;
}

export const shellContent = () => els?.content;

export function updateShell(route) {
  if (!els) return;
  els.app.classList.remove('expanded');
  drawSidebar(route);
  drawTopbar(route);
  document.title = `${route.title || 'FuelDesk'} · FuelDesk`;
}

function drawSidebar(route) {
  const active = route.parent || route.path.replace(/\/:.*$/, '');
  const groups = {};
  ROUTES.filter((r) => r.nav && can(r.perm)).forEach((r) => (groups[r.group] ||= []).push(r));
  const alertCount = can('dashboard.view') ? alerts().filter((a) => a.tone === 'danger').length : 0;
  els.sidebar.replaceChildren(
    h('a', { class: 'brand', href: `#${homeFor(currentUser())}` },
      h('span', { class: 'brand-logo' }, icon('fuel', 18)),
      h('span', { class: 'brand-text' }, h('div', { class: 'brand-name' }, 'Fuel', h('span', 'Desk')), h('div', { class: 'brand-sub' }, 'Station ERP'))),
    h('nav', { class: 'nav' }, Object.entries(groups).map(([group, items]) => [
      h('div', { class: 'nav-group' }, group),
      items.map((r) => h('a', { class: ['nav-link', active === r.path && 'active'], href: `#${r.path}`, title: r.title },
        icon(r.icon), h('span', { class: 'nav-label' }, r.title),
        r.path === '/dashboard' && alertCount ? h('span', { class: 'count' }, alertCount) : null)),
    ])),
  );
}

function shiftPill() {
  const s = currentShift();
  if (!s) return h('a', { class: 'badge warning hide-sm', href: '#/shifts' }, h('span', { class: 'dot' }), 'No open shift');
  return h('a', { class: 'badge success hide-sm', href: `#/shifts/${s.id}` }, h('span', { class: 'dot' }), `${s.template} shift ${s.number} open`);
}

function drawTopbar(route) {
  const user = currentUser();
  const st = db.settings();
  els.topbar.replaceChildren(
    h('button', { class: 'btn btn-ghost btn-icon', 'aria-label': 'Toggle navigation', onClick: () => els.app.classList.toggle('expanded') }, icon('menu')),
    h('div', { class: 'grow row', style: { gap: '12px', minWidth: 0 } },
      h('span', { class: 'topbar-title ellipsis' }, st.stationName),
      can('shifts.view') ? shiftPill() : null),
    h('button', { class: 'btn btn-secondary btn-sm hide-sm', onClick: openSearch, title: 'Search (Ctrl+K)' }, icon('search', 16), 'Search', h('span', { class: 'kbd' }, 'Ctrl K')),
    h('a', { class: 'btn btn-secondary btn-sm', href: '#/time-clock', title: 'Staff time clock' }, icon('clock', 16), h('span', { class: 'hide-sm' }, 'Time Clock')),
    h('button', { class: 'btn btn-ghost btn-icon', title: 'Toggle theme', 'aria-label': 'Toggle theme', onClick: () => { toggleTheme(); drawTopbar(route); } },
      icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')),
    userMenu(user),
  );
}

function userMenu(user) {
  const wrap = h('div', { style: { position: 'relative' } });
  const menu = h('div', { class: 'menu hidden', role: 'menu' },
    h('div', { style: { padding: '8px 10px' } }, h('div', { class: 'strong' }, user.name), h('div', { class: 'xs muted' }, `${ROLE_LABELS[user.role]} · ${user.title || ''}`)),
    h('hr'),
    can('myhr.view') && h('a', { href: '#/my-hr', role: 'menuitem' }, icon('user', 16), 'My HR'),
    h('div', { class: 'xs muted', style: { padding: '6px 10px 2px' } }, 'Switch demo role'),
    db.all('users').filter((u) => u.id !== user.id).map((u) => h('button', { role: 'menuitem', onClick: () => { switchUser(u.id); navigate(homeFor(u)); } },
      avatar(u.name), h('span', { class: 'grow' }, u.name), badge(ROLE_LABELS[u.role]))),
    h('hr'),
    h('button', { role: 'menuitem', onClick: () => { logout(); navigate('/login'); } }, icon('logout', 16), 'Sign out'));
  const toggle = h('button', { class: 'btn btn-ghost', 'aria-haspopup': 'menu', onClick: (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); } },
    avatar(user.name), h('span', { class: 'hide-sm' }, user.name.split(' ')[0]), icon('chevronDown', 14));
  document.addEventListener('click', () => menu.classList.add('hidden'));
  wrap.append(toggle, menu);
  return wrap;
}

export { applyTheme };
