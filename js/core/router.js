// Hash router: matches "#/path/:param" against the route table and renders the page module.
let routes = [];
let outlet = null;
let onNavigate = () => {};
let current = null;

const compile = (path) => new RegExp(`^${path.replace(/:[^/]+/g, '([^/]+)')}$`);

export function startRouter({ table, el, onChange }) {
  routes = table.map((r) => ({ ...r, re: compile(r.path), keys: (r.path.match(/:[^/]+/g) || []).map((k) => k.slice(1)) }));
  outlet = el;
  onNavigate = onChange;
  window.addEventListener('hashchange', render);
  render();
}

export function parseHash() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function navigate(path) {
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}

export const refresh = () => render();
export const currentRoute = () => current;

async function render() {
  const { path, query } = parseHash();
  const match = routes.find((r) => r.re.test(path));
  if (!match) return onNavigate({ redirect: true });
  const values = path.match(match.re).slice(1).map(decodeURIComponent);
  const params = Object.fromEntries(match.keys.map((k, i) => [k, values[i]]));
  current = { ...match, params, query, path };
  const allowed = onNavigate(current);
  if (allowed === false) return;
  const mod = await match.load();
  if (current.path !== path) return; // a newer navigation won
  outlet.replaceChildren();
  outlet.scrollTop = 0;
  window.scrollTo(0, 0);
  await mod.render(outlet, params, query);
}
