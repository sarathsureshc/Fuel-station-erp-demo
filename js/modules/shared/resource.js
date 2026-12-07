// Resource engine: one config → searchable list + filters + CSV export + drawer form + delete.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import * as fmt from '../../core/format.js';
import { toCSV, download } from '../../core/csv.js';
import { button, card, statusBadge, badge, emptyState } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { form } from '../../components/form.js';
import { openDrawer, confirm, toast } from '../../components/overlay.js';
import { filterBar } from '../../components/widgets.js';

export const defineResource = (config) => ({ search: [], filters: [], defaults: {}, ...config });

const refName = (col, id) => {
  const r = db.get(col, id);
  return r ? r.name || r.code || r.plate || id : '—';
};

function cellValue(col, row) {
  const v = row[col.key];
  if (col.render) return col.render(row);
  if (col.ref) return refName(col.ref, v);
  switch (col.format) {
    case 'money': return fmt.money(v);
    case 'qty': return fmt.qty(v);
    case 'litres': return fmt.litres(v);
    case 'date': return fmt.date(v);
    case 'pct': return fmt.pct(v);
    case 'status': return statusBadge(v);
    case 'bool': return v ? badge('Yes', 'success') : badge('No');
    default: return v ?? '—';
  }
}

function csvValue(col, row) {
  const v = row[col.key];
  if (col.csv) return col.csv(row);
  if (col.ref) return refName(col.ref, v);
  return typeof v === 'object' ? JSON.stringify(v) : v;
}

export function openResourceForm(res, record, onSaved) {
  const values = record ? { ...record } : { ...res.defaults };
  const f = form({ fields: res.fields, values });
  const save = () => {
    const vals = f.validate();
    if (!vals) return;
    const data = res.beforeSave ? res.beforeSave(vals, record) : vals;
    const saved = record ? db.update(res.collection, record.id, data) : db.insert(res.collection, data);
    res.afterSave?.(saved, record);
    toast(`${res.singular || 'Record'} ${record ? 'updated' : 'created'}`);
    drawer.close();
    onSaved?.(saved);
  };
  const actions = [button({ label: 'Cancel', onClick: () => drawer.close() }), button({ label: 'Save', variant: 'primary', icon: 'check', onClick: save })];
  if (record && res.deletable !== false) {
    actions.unshift(h('span', { class: 'grow' }, button({
      label: 'Delete', icon: 'trash', variant: 'ghost', onClick: async () => {
        if (!(await confirm({ title: `Delete ${res.singular || 'record'}?`, message: 'This cannot be undone.', okLabel: 'Delete', danger: true }))) return;
        db.remove(res.collection, record.id);
        toast(`${res.singular || 'Record'} deleted`);
        drawer.close();
        onSaved?.();
      },
    })));
  }
  const drawer = openDrawer({ title: record ? `Edit ${res.singular || ''}` : `New ${res.singular || ''}`, body: f.el, actions, wide: res.wide });
}

// Returns a card element listing the resource. Use inside any page.
export function resourceView(res, { onRowClick } = {}) {
  const editable = !res.permissions?.edit || can(res.permissions.edit);
  const state = { q: '' };
  const tableHost = h('div');

  const rows = () => db.all(res.collection).filter((r) => {
    if (res.scope && !res.scope(r)) return false;
    if (state.q && !res.search.some((k) => String(r[k] ?? '').toLowerCase().includes(state.q.toLowerCase()))) return false;
    return res.filters.every((fk) => !state[fk] || String(r[fk]) === String(state[fk]));
  });

  const columns = res.columns.map((c) => ({ ...c, render: (row) => cellValue(c, row) }));
  const draw = () => tableHost.replaceChildren(table({
    columns, rows: rows(), sortKey: res.sortKey, sortDir: res.sortDir || 'asc',
    onRowClick: onRowClick || (editable ? (row) => openResourceForm(res, row, draw) : null),
    empty: emptyState({ icon: res.icon || 'box', title: `No ${res.title.toLowerCase()} yet`, text: 'Create the first one to get started.' }),
  }));

  const filterDefs = res.filters.map((key) => {
    const f = res.fields.find((x) => x.key === key) || {};
    return { key, label: f.label || key, options: f.options, ref: f.ref };
  });
  const exportCsv = () => download(`${res.collection}.csv`, toCSV(res.columns.map((c) => ({ label: c.label, csv: (r) => csvValue(c, r) })), rows()));

  draw();
  return card({
    title: res.title, sub: res.description,
    actions: [
      button({ label: 'Export', icon: 'download', size: 'sm', onClick: exportCsv }),
      editable && button({ label: `New ${res.singular || ''}`, icon: 'plus', variant: 'primary', size: 'sm', onClick: () => openResourceForm(res, null, draw) }),
    ],
    flush: true,
    body: [
      (res.search.length || filterDefs.length) && filterBar({
        search: res.search.length ? `Search ${res.title.toLowerCase()}…` : null, filters: filterDefs,
        onChange: (v) => { Object.assign(state, v); draw(); },
      }),
      tableHost,
    ],
  });
}
