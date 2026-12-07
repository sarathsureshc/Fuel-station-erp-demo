// Audit log: every create / update / delete / void / approve / close, filterable and exportable.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { dateTime } from '../../core/format.js';
import { pageHeader, card, button, statusBadge, avatar } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { filterBar } from '../../components/widgets.js';
import { toCSV, download } from '../../core/csv.js';
import { userName } from '../../services/station.js';
import { dateOf } from '../../core/time.js';

const ACTIONS = ['create', 'update', 'delete', 'void', 'approve', 'close'];

export function render(el) {
  const state = { userId: '', collection: '', action: '', date: '' };
  const all = db.all('auditLog').map((a) => ({ ...a, user: userName(a.userId), day: dateOf(a.at) }));
  const rows = () => all.filter((a) => (!state.userId || a.userId === state.userId) && (!state.collection || a.collection === state.collection)
    && (!state.action || a.action === state.action) && (!state.date || a.day === state.date));
  const columns = [
    { key: 'at', label: 'When', render: (r) => dateTime(r.at), csv: (r) => r.at },
    { key: 'user', label: 'User', render: (r) => h('span', { class: 'row' }, avatar(r.user), r.user) },
    { key: 'action', label: 'Action', render: (r) => statusBadge(r.action), csv: (r) => r.action },
    { key: 'collection', label: 'Area' },
    { key: 'summary', label: 'Record' },
  ];
  const host = h('div');
  const draw = () => host.replaceChildren(table({ columns, rows: rows(), sortKey: 'at', pageSize: 30 }));
  draw();
  const exportCsv = () => download('audit-log.csv', toCSV(columns.map((c) => ({ label: c.label, csv: c.csv || ((r) => r[c.key]) })), rows()));
  el.append(
    pageHeader({ title: 'Audit log', desc: 'A tamper-evident trail of who changed what, and when.', actions: button({ label: 'Export CSV', icon: 'download', onClick: exportCsv }) }),
    card({
      flush: true,
      body: [filterBar({
        filters: [
          { key: 'userId', label: 'Users', ref: 'users' },
          { key: 'collection', label: 'Areas', options: [...new Set(all.map((a) => a.collection))].sort() },
          { key: 'action', label: 'Actions', options: ACTIONS },
          { key: 'date', label: 'Date', type: 'date' },
        ],
        onChange: (v) => { Object.assign(state, v); draw(); },
      }), host],
    }),
  );
}
