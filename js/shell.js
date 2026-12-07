// App shell: grouped navigation rail, topbar (shift status, search, time clock, theme, user menu).
import { h, icon } from './core/dom.js';
import { db } from './core/db.js';
import { can, currentUser, logout, switchUser, ROLE_LABELS, homeFor } from './core/auth.js';
import { navigate } from './core/router.js';
import { ROUTES } from './routes.js';
import { avatar } from './components/ui.js';
import { currentShift } from './services/shift.js';
import { alerts } from './services/alerts.js';
import { openSearch } from './modules/shared/search.js';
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
  document.title = `${route.title || 'FuelDesk'}, FuelDesk`;
}

const collapsedGroups = () => db.settings().navCollapsed || {};

function toggleGroup(group, btn, list) {
  const next = { ...collapsedGroups(), [group]: !collapsedGroups()[group] };
  db.saveSettings({ navCollapsed: next });
  btn.setAttribute('aria-expanded', String(!next[group]));
  list.hidden = next[group];
}

function navGroup(group, items, active, alarmCount) {
  const holdsActive = items.some((r) => r.path === active);
  const closed = Boolean(collapsedGroups()[group]) && !holdsActive;
  const id = `nav-${group.toLowerCase().replace(/\W+/g, '-')}`;
  const list = h('div', { class: 'nav-items', id, hidden: closed }, items.map((r) => h('a', {
    class: ['nav-link', active === r.path && 'active'], href: `#${r.path}`, title: r.title, 'aria-current': active === r.path ? 'page' : null,
  }, icon(r.icon), h('span', { class: 'nav-label' }, r.title),
  r.path === '/dashboard' && alarmCount ? h('span', { class: 'count alarm', title: `${alarmCount} urgent` }, alarmCount) : null)));
  const btn = h('button', { class: 'nav-group', type: 'button', 'aria-expanded': String(!closed), 'aria-controls': id, onClick: () => toggleGroup(group, btn, list) },
    group, icon('chevronDown', 14));
  return [btn, list];
}

function drawSidebar(route) {
  const active = route.parent || route.path.replace(/\/:.*$/, '');
  const groups = {};
  ROUTES.filter((r) => r.nav && can(r.perm)).forEach((r) => (groups[r.group] ||= []).push(r));
  const alarmCount = can('dashboard.view') ? alerts().filter((a) => a.tone === 'danger').length : 0;
  els.sidebar.replaceChildren(
    h('a', { class: 'brand', href: `#${homeFor(currentUser())}` },
      h('span', { class: 'brand-logo' }, icon('fuel', 17)),
      h('span', { class: 'brand-text' }, h('div', { class: 'brand-name' }, 'FuelDesk'), h('div', { class: 'brand-sub' }, db.settings().stationName))),
    h('nav', { class: 'nav' }, Object.entries(groups).map(([group, items]) => navGroup(group, items, active, alarmCount))),
  );
}

function shiftStatus() {
  const s = currentShift();
  const pending = db.filter('shifts', (x) => x.status === 'pending').length;
  if (pending && can('shifts.manage')) return h('a', { class: 'status warn', href: '#/shifts' }, h('span', { class: 'dot' }), `${pending} shift${pending > 1 ? 's' : ''} to approve`);
  if (!s) return h('a', { class: 'status warn', href: '#/shifts' }, h('span', { class: 'dot' }), 'No open shift');
  return h('a', { class: 'status on', href: `#/shifts/${s.id}` }, h('span', { class: 'dot' }), `${s.template} shift ${s.number} open`);
}

function drawTopbar(route) {
  const user = currentUser();
  els.topbar.replaceChildren(
    h('button', { class: 'btn btn-ghost btn-icon', 'aria-label': 'Show navigation', onClick: () => els.app.classList.toggle('expanded') }, icon('menu')),
    h('div', { class: 'grow row gap-4' },
      h('span', { class: 'topbar-title ellipsis' }, route.title || ''),
      can('shifts.view') ? shiftStatus() : null),
    h('button', { class: 'btn btn-secondary btn-sm hide-sm', onClick: openSearch, title: 'Search (Ctrl+K)' }, icon('search', 16), 'Search', h('span', { class: 'kbd' }, 'Ctrl K')),
    h('a', { class: 'btn btn-ghost btn-sm', href: '#/time-clock', title: 'Staff time clock' }, icon('clock', 16), h('span', { class: 'hide-sm' }, 'Time clock')),
    h('button', { class: 'btn btn-ghost btn-icon', title: 'Switch light or dark theme', 'aria-label': 'Switch light or dark theme', onClick: () => { toggleTheme(); drawTopbar(route); } },
      icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')),
    userMenu(user),
  );
}

function userMenu(user) {
  const wrap = h('div', { class: 'relative' });
  const menu = h('div', { class: 'menu hidden', role: 'menu' },
    h('div', { class: 'menu-head' }, h('div', { class: 'strong' }, user.name), h('div', { class: 'xs muted' }, ROLE_LABELS[user.role])),
    h('hr'),
    can('myhr.view') && h('a', { href: '#/my-hr', role: 'menuitem' }, icon('user', 16), 'My HR'),
    h('div', { class: 'xs muted menu-label' }, 'Switch demo user'),
    db.all('users').filter((u) => u.id !== user.id).map((u) => h('button', { role: 'menuitem', onClick: () => { switchUser(u.id); navigate(homeFor(u)); } },
      avatar(u.name), h('span', { class: 'grow' }, u.name), h('span', { class: 'xs muted' }, ROLE_LABELS[u.role]))),
    h('hr'),
    h('button', { role: 'menuitem', onClick: () => { logout(); navigate('/login'); } }, icon('logout', 16), 'Sign out'));
  const toggle = h('button', { class: 'btn btn-ghost', 'aria-haspopup': 'menu', 'aria-label': `Account: ${user.name}`, onClick: (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); } },
    avatar(user.name), h('span', { class: 'hide-sm' }, user.name.split(' ')[0]), icon('chevronDown', 14));
  document.addEventListener('click', () => menu.classList.add('hidden'));
  wrap.append(toggle, menu);
  return wrap;
}

export { applyTheme };
