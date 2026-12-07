// Bootstrap: seed on first run, theme, auth guard, router, keyboard shortcuts.
import { db } from './core/db.js';
import { startRouter, navigate } from './core/router.js';
import { can, currentUser, homeFor } from './core/auth.js';
import { ROUTES } from './routes.js';
import { buildShell, updateShell, shellContent, applyTheme } from './shell.js';
import { seedDemo } from './seed/seed.js';
import { openSearch } from './modules/shared/search.js';
import { h } from './core/dom.js';
import { setRefSource } from './components/form.js';

const root = document.getElementById('root');
const outlet = h('div', { class: 'contents' });

// Demo data seeded before schema 3 was priced in dollars, so it is rebuilt once in rupees.
const needsSeed = () => !db.isSeeded() || (db.meta().schemaVersion || 1) < 3;

async function boot() {
  if (needsSeed()) {
    root.replaceChildren(h('div', { class: 'splash' }, h('div', { class: 'stack items-center' }, h('div', { class: 'signin-brand' }, 'FuelDesk'), h('p', { class: 'muted' }, 'Preparing 30 days of demo data…'))));
    await seedDemo();
  }
  db.migrate();
  setRefSource((collection) => db.all(collection));
  applyTheme();
  startRouter({ table: ROUTES, el: outlet, onChange: onRoute });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && currentUser()) { e.preventDefault(); openSearch(); }
    if (e.key === 'F2' && can('pos.use')) { e.preventDefault(); navigate('/pos'); }
  });
}

// Guards + shell switching. Returns false to cancel rendering.
function onRoute(route) {
  const user = currentUser();
  if (route.redirect) { navigate(user ? homeFor(user) : '/login'); return false; }
  if (!route.public && !user) { navigate('/login'); return false; }
  if (route.perm && !can(route.perm)) { navigate(homeFor(user)); return false; }
  if (route.bare) {
    if (root.firstChild !== outlet) root.replaceChildren(outlet);
    return true;
  }
  if (!shellContent() || !root.contains(shellContent())) buildShell(root);
  const content = shellContent();
  if (outlet.parentNode !== content) content.replaceChildren(outlet);
  updateShell(route);
  return true;
}

window.addEventListener('error', (e) => console.error(e.error || e.message));
boot();
