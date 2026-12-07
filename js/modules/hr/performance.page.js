// Staff sales: who sold what each day — leaderboard, fuel mix, sales per hour, cash short/excess, incentives.
import { h } from '../../core/dom.js';
import { money, litres, hours, int, shortDate } from '../../core/format.js';
import { today, addDays, monthOf, dateRange } from '../../core/time.js';
import { pageHeader, card, kpi, seg, avatar, badge, emptyState } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { lineChart } from '../../components/chart.js';
import { toCSV, download } from '../../core/csv.js';
import { leaderboard } from '../../services/hr/performance.js';
import { navigate } from '../../core/router.js';
import { dateInput } from './hr-ui.js';
import { fuelMiniBars, varianceBadge } from './profile-tabs.js';

const PERIODS = [
  { key: 'yesterday', label: 'Yesterday', range: () => [addDays(today(), -1), addDays(today(), -1)] },
  { key: 'today', label: 'Today', range: () => [today(), today()] },
  { key: 'week', label: 'Last 7 days', range: () => [addDays(today(), -7), addDays(today(), -1)] },
  { key: 'month', label: 'This month', range: () => [`${monthOf(today())}-01`, today()] },
  { key: 'custom', label: 'Custom' },
];

function trend(row, from, to) {
  const days = row.days;
  if (dateRange(from, to).length < 2) return h('p', { class: 'muted small' }, 'Pick a range of two or more days to see the trend.');
  return lineChart({
    labels: days.map((d) => shortDate(d.date)), fmt: (v) => money(v, { compact: true }), ariaLabel: `${row.emp.name} daily sales`,
    series: [{ name: 'Total sales', color: 'var(--primary)', values: days.map((d) => d.total) }, { name: 'Shop', color: 'var(--accent)', values: days.map((d) => d.shopAmount) }],
  });
}

export function render(el) {
  const state = { period: 'week', from: '', to: '', selected: null };
  const host = h('div', { class: 'stack' });
  const custom = h('span', { class: 'row' });

  function draw() {
    const p = PERIODS.find((x) => x.key === state.period);
    if (p.range) [state.from, state.to] = p.range();
    custom.replaceChildren(...(state.period === 'custom' ? [dateInput(state.from, (v) => { state.from = v; draw(); }, 'From'), dateInput(state.to, (v) => { state.to = v; draw(); }, 'To')] : []));
    const rows = leaderboard(state.from, state.to);
    if (!rows.length) return host.replaceChildren(card({ body: emptyState({ icon: 'award', title: 'No sales in this period', text: 'Choose another period.' }) }));
    const sel = rows.find((r) => r.employeeId === state.selected) || rows[0];
    const maxL = Math.max(...rows.flatMap((r) => Object.values(r.litresByProduct)), 1);
    const columns = [
      { key: 'rank', label: '#', sortable: false, render: (r) => h('span', { class: 'rank' }, rows.indexOf(r) + 1) },
      { key: 'name', label: 'Employee', sort: (r) => r.emp.name, render: (r) => h('div', { class: 'row lb-name' }, avatar(r.emp.name), h('div', {}, h('div', { class: 'strong' }, r.emp.name), h('div', { class: 'xs muted' }, `${r.emp.designation} · ${r.shifts} shift${r.shifts > 1 ? 's' : ''}`))), csv: (r) => r.emp.name },
      { key: 'litres', label: 'Fuel litres', width: '220px', render: (r) => fuelMiniBars(r.litresByProduct, maxL), total: (all) => litres(sum(all, (r) => r.litres)), csv: (r) => r.litres },
      { key: 'fuelAmount', label: 'Fuel sales', align: 'right', render: (r) => money(r.fuelAmount), total: (all) => money(sum(all, (r) => r.fuelAmount)) },
      { key: 'shopAmount', label: 'Shop sales', align: 'right', render: (r) => money(r.shopAmount), total: (all) => money(sum(all, (r) => r.shopAmount)) },
      { key: 'transactions', label: 'Txns', align: 'right', total: (all) => int(sum(all, (r) => r.transactions)) },
      { key: 'worked', label: 'Hours', align: 'right', render: (r) => hours(r.worked), total: (all) => hours(sum(all, (r) => r.worked)) },
      { key: 'perHour', label: 'Sales / hour', align: 'right', render: (r) => h('b', money(r.perHour)) },
      { key: 'incentive', label: 'Incentive', align: 'right', render: (r) => (r.incentive ? badge(money(r.incentive), 'success') : '—'), total: (all) => money(sum(all, (r) => r.incentive)) },
      { key: 'variance', label: 'Cash short / excess', align: 'right', render: (r) => varianceBadge(r.variance), total: (all) => varianceBadge(sum(all, (r) => r.variance)) },
    ];
    const top = [...rows].sort((a, b) => b.perHour - a.perHour)[0];
    host.replaceChildren(
      h('div', { class: 'grid kpis' },
        kpi({ label: 'Top seller', value: rows[0].emp.name.split(' ')[0], hint: money(rows[0].total), icon: 'award', tone: 'accent' }),
        kpi({ label: 'Best sales / hour', value: money(top.perHour), hint: top.emp.name, icon: 'zap', tone: 'success' }),
        kpi({ label: 'Litres sold by staff', value: litres(sum(rows, (r) => r.litres), { compact: true }), icon: 'droplet' }),
        kpi({ label: 'Cash shortages', value: money(sum(rows, (r) => r.shortages)), icon: 'alert', tone: 'danger' }),
        kpi({ label: 'Incentives earned', value: money(sum(rows, (r) => r.incentive)), icon: 'star', tone: 'info' })),
      card({
        title: 'Leaderboard', sub: `${shortDate(state.from)} – ${shortDate(state.to)} · click a row to see the trend`, flush: true,
        actions: [h('button', { class: 'btn btn-secondary btn-sm', onClick: () => download(`staff-sales_${state.from}_${state.to}.csv`, toCSV(columns.filter((c) => c.key !== 'rank'), rows)) }, 'Export CSV')],
        body: table({ columns, rows, pageSize: 20, footer: true, onRowClick: (r) => { state.selected = r.employeeId; draw(); } }),
      }),
      card({
        title: `${sel.emp.name} · daily sales trend`, sub: sel.incentives.map((i) => `${i.rule.name}: ${money(i.amount)}`).join(' · ') || 'No incentives earned in this period',
        actions: [h('button', { class: 'btn btn-secondary btn-sm', onClick: () => navigate(`/hr/employees/${sel.employeeId}?tab=sales`) }, 'Open profile')],
        body: trend(sel, state.from, state.to),
      }));
  }

  const segWrap = h('span');
  const drawSeg = () => segWrap.replaceChildren(seg({ items: PERIODS, active: state.period, onChange: (k) => { state.period = k; drawSeg(); draw(); } }));
  el.append(pageHeader({
    title: 'Staff sales performance', crumbs: 'HR', desc: 'Sales done by each employee per day — from nozzle meter readings and POS transactions.',
    actions: [custom, segWrap],
  }), host);
  drawSeg();
  draw();
}
