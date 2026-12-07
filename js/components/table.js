// Data table with sorting, pagination, totals footer and row click.
import { h, icon } from '../core/dom.js';
import { emptyState } from './ui.js';

// columns: [{ key, label, align:'right', render(row), sort(row) → value, total(rows) → node|string, width }]
export function table({ columns, rows, onRowClick, empty, pageSize = 25, sortKey, sortDir = 'desc', footer = true }) {
  const state = { sortKey, sortDir, page: 0 };
  const wrap = h('div');

  const sortValue = (col, row) => (col.sort ? col.sort(row) : row[col.key]);
  function sorted() {
    const col = columns.find((c) => c.key === state.sortKey);
    if (!col) return rows;
    const dir = state.sortDir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = sortValue(col, a);
      const vb = sortValue(col, b);
      if (va === vb) return 0;
      if (va === undefined || va === null) return 1;
      if (vb === undefined || vb === null) return -1;
      return (va > vb ? 1 : -1) * dir;
    });
  }

  function headCell(c) {
    const sortable = c.sortable !== false && (c.sort || c.key);
    const active = state.sortKey === c.key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    const sortBy = () => {
      state.sortDir = active && state.sortDir === 'desc' ? 'asc' : 'desc';
      state.sortKey = c.key;
      draw();
    };
    return h('th', {
      scope: 'col', class: [c.align === 'right' && 'num', sortable && 'sortable'], style: c.width ? { width: c.width } : null,
      tabindex: sortable ? '0' : null, 'aria-sort': active ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : null,
      onClick: sortable ? sortBy : null,
      onKeydown: sortable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sortBy(); } } : null,
    }, c.label, arrow);
  }

  function bodyRow(row) {
    return h('tr', {
      class: onRowClick && 'clickable', tabindex: onRowClick ? '0' : null, onClick: onRowClick ? () => onRowClick(row) : null,
      onKeydown: onRowClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row); } : null,
    },
      columns.map((c) => h('td', { class: c.align === 'right' && 'num' }, c.render ? c.render(row) : row[c.key] ?? '—')));
  }

  function draw() {
    if (!rows.length) {
      wrap.replaceChildren(empty || emptyState({ icon: 'search', title: 'No records found', text: 'Try changing the filters or add a new record.' }));
      return;
    }
    const all = sorted();
    const pages = Math.ceil(all.length / pageSize);
    state.page = Math.min(state.page, pages - 1);
    const pageRows = all.slice(state.page * pageSize, (state.page + 1) * pageSize);
    const hasTotals = footer && columns.some((c) => c.total);
    wrap.replaceChildren(...[
      h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', h('tr', columns.map(headCell))),
        h('tbody', pageRows.map(bodyRow)),
        hasTotals && h('tfoot', h('tr', columns.map((c, i) => h('td', { class: c.align === 'right' && 'num' },
          c.total ? c.total(all) : i === 0 ? 'Total' : '')))))),
      pages > 1 && h('div', { class: 'table-foot' },
        `${state.page * pageSize + 1}–${Math.min(all.length, (state.page + 1) * pageSize)} of ${all.length}`,
        h('span', { class: 'right row' },
          h('button', { class: 'btn btn-ghost btn-sm btn-icon', disabled: state.page === 0, 'aria-label': 'Previous page', onClick: () => { state.page--; draw(); } }, icon('chevronLeft', 16)),
          `Page ${state.page + 1} of ${pages}`,
          h('button', { class: 'btn btn-ghost btn-sm btn-icon', disabled: state.page >= pages - 1, 'aria-label': 'Next page', onClick: () => { state.page++; draw(); } }, icon('chevronRight', 16)))),
    ].filter(Boolean));
  }

  draw();
  return wrap;
}

export const sum = (rows, fn) => rows.reduce((s, r) => s + (Number(fn(r)) || 0), 0);
