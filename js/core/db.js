// The only gateway to browser storage: CRUD per collection, numbering, audit log, events, backup.
const PREFIX = 'fd:v1:';
const META_KEY = 'fd:meta';
export const SCHEMA_VERSION = 3;

// Each entry upgrades stored data from version n - 1 to n.
const MIGRATIONS = {
  2: () => { if (db.settings().cashTolerance === undefined) db.saveSettings({ cashTolerance: 20 }); },
  // The station moved to Indian rupees; a dollar-scale tolerance of 20 would flag almost every shift.
  3: () => {
    const s = db.settings();
    if (s.currency === '$') db.saveSettings({ currency: '₹' });
    if (s.cashTolerance === 20) db.saveSettings({ cashTolerance: 200 });
  },
};

const AUDITED = new Set([
  'shifts', 'sales', 'dips', 'fuelReceipts', 'prices', 'purchaseOrders', 'supplierBills', 'supplierPayments',
  'invoices', 'customerPayments', 'expenses', 'bankTxns', 'dayCloses', 'timesheets', 'leaveRequests',
  'advances', 'payrollRuns', 'stockMoves', 'employees', 'products', 'customers',
]);

const cache = new Map();
const listeners = new Set();
let actor = () => null;

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

function load(col) {
  if (!cache.has(col)) cache.set(col, read(PREFIX + col, []));
  return cache.get(col);
}

function persist(col) {
  try {
    localStorage.setItem(PREFIX + col, JSON.stringify(cache.get(col)));
  } catch (err) {
    emit({ type: 'error', col, err });
    throw new Error('Browser storage is full. Export a backup and reset demo data.');
  }
}

function emit(event) {
  listeners.forEach((fn) => fn(event));
}

const uid = (col) => `${col.slice(0, 3)}_${Math.random().toString(36).slice(2, 10)}`;

function audit(action, col, rec) {
  if (!AUDITED.has(col)) return;
  const log = load('auditLog');
  log.push({
    id: uid('aud'), at: new Date().toISOString(), userId: actor(), action, collection: col,
    recordId: rec.id, summary: rec.number || rec.name || rec.code || rec.date || '',
  });
  if (log.length > 3000) log.splice(0, log.length - 3000);
  persist('auditLog');
}

export const db = {
  all: (col) => load(col),
  get: (col, id) => load(col).find((r) => r.id === id) || null,
  find: (col, fn) => load(col).find(fn) || null,
  filter: (col, fn) => load(col).filter(fn),

  insert(col, data) {
    const now = new Date().toISOString();
    const rec = { id: uid(col), createdAt: now, updatedAt: now, ...data };
    load(col).push(rec);
    persist(col);
    audit('create', col, rec);
    emit({ type: 'insert', col, rec });
    return rec;
  },

  update(col, id, patch, action = 'update') {
    const list = load(col);
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) throw new Error(`${col}/${id} not found`);
    list[i] = { ...list[i], ...patch, updatedAt: new Date().toISOString() };
    persist(col);
    audit(action, col, list[i]);
    emit({ type: 'update', col, rec: list[i] });
    return list[i];
  },

  remove(col, id) {
    const list = load(col);
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) return;
    const [rec] = list.splice(i, 1);
    persist(col);
    audit('delete', col, rec);
    emit({ type: 'remove', col, rec });
  },

  // Bulk replace without audit (seeding / import).
  replaceAll(col, records) {
    cache.set(col, records);
    persist(col);
  },

  meta: () => read(META_KEY, { schemaVersion: SCHEMA_VERSION, counters: {}, closedUntil: '' }),
  setMeta(patch) {
    const next = { ...db.meta(), ...patch };
    localStorage.setItem(META_KEY, JSON.stringify(next));
    return next;
  },

  nextNumber(prefix, width = 4) {
    const meta = db.meta();
    const n = (meta.counters[prefix] || 0) + 1;
    db.setMeta({ counters: { ...meta.counters, [prefix]: n } });
    return `${prefix}-${String(n).padStart(width, '0')}`;
  },

  settings: () => load('settings')[0] || {},
  saveSettings(patch) {
    const current = db.settings();
    cache.set('settings', [{ ...current, ...patch }]);
    persist('settings');
    emit({ type: 'update', col: 'settings' });
  },

  isSeeded: () => Boolean(db.meta().seededAt),
  setActor: (fn) => { actor = fn; },
  on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  collections: () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)),

  exportAll() {
    const data = {};
    db.collections().forEach((col) => { data[col] = load(col); });
    return { app: 'FuelDesk', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), meta: db.meta(), data };
  },

  importAll(backup) {
    if (backup?.app !== 'FuelDesk' || !backup.data) throw new Error('Not a FuelDesk backup file');
    db.clearAll();
    Object.entries(backup.data).forEach(([col, rows]) => db.replaceAll(col, rows));
    localStorage.setItem(META_KEY, JSON.stringify(backup.meta));
    db.migrate();
  },

  // Brings stored data (or an older backup) up to SCHEMA_VERSION; safe to run on every boot.
  migrate() {
    const from = db.meta().schemaVersion || 1;
    for (let v = from + 1; v <= SCHEMA_VERSION; v++) MIGRATIONS[v]?.();
    if (from !== SCHEMA_VERSION) db.setMeta({ schemaVersion: SCHEMA_VERSION });
  },

  clearAll() {
    Object.keys(localStorage).filter((k) => k.startsWith('fd:')).forEach((k) => localStorage.removeItem(k));
    cache.clear();
  },

  sizeBytes: () => Object.keys(localStorage).filter((k) => k.startsWith('fd:'))
    .reduce((sum, k) => sum + (localStorage.getItem(k) || '').length * 2, 0),
};
