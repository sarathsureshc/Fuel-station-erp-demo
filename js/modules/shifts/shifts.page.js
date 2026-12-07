// Shift list: KPIs, filters, status, staff, litres, totals and cash variance.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money, litres, date as fmtDate, time, int } from '../../core/format.js';
import { addDays, today } from '../../core/time.js';
import { navigate } from '../../core/router.js';
import { pageHeader, kpi, card, button, statusBadge, badge, avatar } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { filterBar } from '../../components/widgets.js';
import { employeeName } from '../../services/station.js';
import { staffOf, shiftTotals, isCashException } from '../../services/shift.js';
import { fuelOfShift } from '../../services/ops-stats.js';
import { openShiftDrawer } from './open-shift.js';

// Totals: frozen snapshot for approved shifts, live calc otherwise.
function figures(s) {
  if (s.snapshot) return { litres: s.snapshot.litres, total: s.snapshot.total, variance: s.snapshot.variance };
  if (s.status === 'pending') { const t = shiftTotals(s); return { litres: t.litres, total: t.total, variance: t.variance }; }
  const est = Object.values(fuelOfShift(s));
  return { litres: est.reduce((a, v) => a + v.litres, 0), total: null, variance: null, estimated: true };
}

// Small differences print as plain figures; only out-of-tolerance ones get a coloured label.
export const varianceBadge = (v) => {
  if (v === null || v === undefined) return h('span', { class: 'muted' }, '—');
  if (Math.abs(v) < 0.005) return h('span', { class: 'muted' }, 'Balanced');
  if (!isCashException(v)) return h('span', { class: 'num' }, money(v, { sign: true }));
  return v < 0 ? badge(`Short ${money(-v)}`, 'danger') : badge(`Excess ${money(v)}`, 'warning');
};

export function render(el) {
  const state = { status: '', template: '', from: addDays(today(), -13) };
  const host = h('div');
  const all = () => db.all('shifts').map((s) => ({ ...s, f: figures(s) })).sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const rows = () => all().filter((s) => (!state.status || s.status === state.status) && (!state.template || s.template === state.template) && (!state.from || s.date >= state.from));

  const draw = () => host.replaceChildren(table({
    rows: rows(), pageSize: 15, onRowClick: (s) => navigate(`/shifts/${s.id}`),
    columns: [
      { key: 'number', label: 'Shift', render: (s) => h('span', { class: 'strong' }, s.number) },
      { key: 'date', label: 'Date', render: (s) => fmtDate(s.date) },
      { key: 'template', label: 'Template' },
      { key: 'status', label: 'Status', render: (s) => statusBadge(s.status === 'pending' ? 'pending' : s.status) },
      { key: 'staff', label: 'Staff', sortable: false, render: (s) => h('div', { class: 'row gap-1' }, staffOf(s).map((id) => h('span', { title: employeeName(id) }, avatar(employeeName(id))))) },
      { key: 'hours', label: 'Opened – Closed', render: (s) => `${time(s.openedAt)} – ${s.closedAt ? time(s.closedAt) : 'running'}` },
      { key: 'litres', label: 'Litres', align: 'right', sort: (s) => s.f.litres, render: (s) => (s.f.estimated ? h('span', { class: 'muted' }, `~${litres(s.f.litres)}`) : litres(s.f.litres)), total: (r) => litres(sum(r, (s) => s.f.litres)) },
      { key: 'total', label: 'Sales', align: 'right', sort: (s) => s.f.total, render: (s) => (s.f.total === null ? '—' : money(s.f.total)), total: (r) => money(sum(r, (s) => s.f.total)) },
      { key: 'variance', label: 'Cash', align: 'right', sort: (s) => s.f.variance, render: (s) => varianceBadge(s.f.variance) },
    ],
  }));

  const recent = all().filter((s) => s.date >= addDays(today(), -6) && s.status !== 'open');
  el.append(
    pageHeader({
      title: 'Shifts', desc: 'Open, close and approve shifts. Meter readings drive fuel sales and cash settlement.',
      actions: [can('shifts.manage') && button({ label: 'Open shift', icon: 'play', variant: 'primary', onClick: () => openShiftDrawer() })],
    }),
    h('div', { class: 'grid kpis k4' },
      kpi({ label: 'Open now', value: int(db.filter('shifts', (s) => s.status === 'open').length), icon: 'play', tone: 'success' }),
      kpi({ label: 'Awaiting approval', value: int(db.filter('shifts', (s) => s.status === 'pending').length), icon: 'clock', tone: 'accent' }),
      kpi({ label: 'Litres, last 7 days', value: litres(sum(recent, (s) => s.f.litres), { compact: true }), icon: 'fuel', tone: 'info' }),
      kpi({ label: 'Net cash variance, 7 days', value: money(sum(recent, (s) => s.f.variance || 0)), icon: 'cash', tone: sum(recent, (s) => s.f.variance || 0) < 0 ? 'danger' : 'success' })),
    card({
      flush: true,
      body: [filterBar({
        values: state,
        filters: [
          { key: 'status', label: 'Statuses', options: [{ value: 'open', label: 'Open' }, { value: 'pending', label: 'Awaiting approval' }, { value: 'closed', label: 'Closed' }] },
          { key: 'template', label: 'Templates', options: ['Morning', 'Evening', 'Night'] },
          { key: 'from', label: 'From date', type: 'date' },
        ],
        onChange: (v) => { Object.assign(state, v); draw(); },
      }), host],
    }),
  );
  draw();
}
