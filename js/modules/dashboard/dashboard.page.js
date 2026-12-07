// Dashboard: exceptions first, then today's figures, the forecourt diagram, trends, the open shift and recent sales.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can, currentUser } from '../../core/auth.js';
import { money, litres, int, shortDate, time, date as fmtDate, dayName } from '../../core/format.js';
import { today, addDays } from '../../core/time.js';
import { pageHeader, kpi, card, button, emptyState, fuelColor } from '../../components/ui.js';
import { barChart, lineChart, donutChart } from '../../components/chart.js';
import { table } from '../../components/table.js';
import { navigate } from '../../core/router.js';
import { fuels, nozzleLabel, employeeName, customerName } from '../../services/station.js';
import { currentShift, shiftSales } from '../../services/shift.js';
import { alerts } from '../../services/alerts.js';
import { dayFigures, daySeries, hourly, salesByDate } from '../../services/ops-stats.js';
import { saleTotal, methodLabel } from '../../services/sales.js';
import { openShiftDrawer } from '../shifts/open-shift.js';
import { openDipDrawer, openReceiptDrawer } from '../tanks/tank-forms.js';
import { forecourtCard } from './forecourt.js';

const deltaPct = (a, b) => (b ? ((a - b) / b) * 100 : null);
const SHOWN = 5;

export function render(el) {
  const limited = currentUser().role === 'cashier';
  const t = today();
  el.append(
    pageHeader({ title: `Today, ${fmtDate(t)}`, desc: `${db.settings().stationName}. Figures for the open shift are estimates until it closes.`, actions: quickActions() }),
    !limited && exceptionsCard(),
    figures(t, limited),
    forecourtCard((tank) => navigate(`/tanks/${tank.id}`)),
    h('div', { class: 'grid c2-1' }, salesTrend(t), paymentMix(t)),
    h('div', { class: 'grid c2-1' }, hourlyCard(t), activeShiftCard()),
    recentSales(),
  );
}

function quickActions() {
  return [
    can('tanks.dip') && button({ label: 'Record dip', icon: 'droplet', onClick: () => openDipDrawer(() => navigate('/dashboard')) }),
    can('tanks.receive') && button({ label: 'Receive fuel', icon: 'truck', onClick: () => openReceiptDrawer(() => navigate('/dashboard')) }),
    can('shifts.manage') && !currentShift() && button({ label: 'Open shift', icon: 'clock', onClick: () => openShiftDrawer() }),
    can('pos.use') && button({ label: 'New sale', icon: 'pos', variant: 'primary', onClick: () => navigate('/pos') }),
  ];
}

const excRow = (a) => h('li', { class: ['exc', a.tone] },
  h('div', {}, h('div', { class: 'exc-title' }, a.title), h('div', { class: 'exc-text' }, a.text)),
  h('a', { class: 'btn btn-secondary btn-sm', href: `#${a.to}` }, a.action));

function exceptionsCard() {
  const list = alerts();
  const urgent = list.filter((a) => a.tone === 'danger').length;
  if (!list.length) return card({ body: h('div', { class: 'all-clear' }, icon('checkCircle', 18), 'Nothing needs your attention right now.'), flush: true });
  const ul = h('ul', { class: 'exceptions' }, list.slice(0, SHOWN).map(excRow));
  const more = list.length > SHOWN && h('div', { class: 'exc-more' }, h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: (e) => {
    ul.append(...list.slice(SHOWN).map(excRow));
    e.currentTarget.parentElement.remove();
  } }, `Show ${list.length - SHOWN} more`));
  return card({ title: 'Needs attention', sub: `${list.length} open, ${urgent} urgent`, flush: true, body: h('div', {}, ul, more) });
}

function figures(t, limited) {
  const now = dayFigures(t);
  const y = dayFigures(addDays(t, -1));
  const wk = dayFigures(addDays(t, -8));
  const lastWeek = addDays(t, -7);
  const fuelHint = fuels().map((p) => `${p.name} ${litres(now.fuel.byProduct[p.id]?.litres || 0, { compact: true })}`).join(', ');
  return h('div', { class: ['grid kpis dash', limited && 'lim'] },
    kpi({ label: 'Sales today so far', value: money(now.total, { whole: true }), hero: true, hint: `Last ${dayName(lastWeek)} full day: ${money(dayFigures(lastWeek).total, { whole: true })}` }),
    kpi({ label: 'Fuel sold today', value: litres(now.fuel.litres, { compact: true }), hint: fuelHint }),
    kpi({ label: 'Shop sales today', value: money(now.shopAmount, { whole: true }), hint: `${int(salesByDate(t).filter((s) => s.type === 'shop').length)} receipts` }),
    kpi({ label: 'Credit sales today', value: money(now.credit, { compact: true }), hint: 'Fleet and account customers' }),
    !limited && kpi({ label: 'Yesterday’s sales', value: money(y.total, { compact: true }), delta: deltaPct(y.total, wk.total), deltaLabel: `vs ${dayName(addDays(t, -8))} before` }),
    !limited && kpi({ label: 'Yesterday’s margin', value: money(y.margin, { compact: true }), delta: deltaPct(y.margin, wk.margin), deltaLabel: `vs ${dayName(addDays(t, -8))} before` }),
  );
}

function salesTrend(t) {
  const series = daySeries(14, t);
  const labels = series.map((d) => shortDate(d.date));
  const fuelSeries = fuels().map((p) => ({ name: p.name, color: fuelColor(p), values: series.map((d) => d.fuel.byProduct[p.id]?.amount || 0) }));
  const shop = { name: 'Shop', color: 'var(--series-4)', values: series.map((d) => d.shopAmount) };
  const total = series.reduce((a, d) => a + d.total, 0);
  return card({
    title: 'Sales, last 14 days', sub: `${money(total, { compact: true })} in total. Today is an estimate.`,
    actions: [button({ label: 'Reports', size: 'sm', variant: 'ghost', onClick: () => navigate('/reports') })],
    body: barChart({ labels, series: [...fuelSeries, shop], fmt: (v) => money(v, { compact: true }), ariaLabel: 'Daily sales by fuel for 14 days' }),
  });
}

function paymentMix(t) {
  const days = daySeries(7, addDays(t, -1));
  const sum = (fn) => days.reduce((a, d) => a + fn(d), 0);
  const items = [
    { label: 'Cash', value: sum((d) => d.cash), color: 'var(--series-1)' },
    { label: 'Card', value: sum((d) => d.nonCash.card), color: 'var(--series-2)' },
    { label: 'Mobile', value: sum((d) => d.nonCash.mobile), color: 'var(--series-3)' },
    { label: 'Fleet and credit', value: sum((d) => d.nonCash.fleet + d.nonCash.credit), color: 'var(--series-5)' },
  ];
  const total = items.reduce((a, i) => a + i.value, 0);
  return card({ title: 'How customers paid', sub: 'Last 7 days', body: donutChart({ items, size: 150, fmt: (v) => money(v, { compact: true }), center: { value: money(total, { compact: true }), label: '7 days' } }) });
}

function activeShiftCard() {
  const s = currentShift();
  if (!s) {
    return card({ title: 'Open shift', body: emptyState({ icon: 'clock', title: 'No shift is open', text: 'Open a shift to start selling fuel.', action: can('shifts.manage') && button({ label: 'Open shift', variant: 'primary', onClick: () => openShiftDrawer() }) }) });
  }
  const sales = shiftSales(s.id);
  const staff = [...new Set(s.readings.map((r) => r.attendantId))];
  const hrs = ((Date.now() - new Date(s.openedAt)) / 3600000).toFixed(1);
  return card({
    title: `${s.template} shift ${s.number}`, sub: `Opened ${time(s.openedAt)}, running ${hrs} h`,
    body: h('div', { class: 'stack' },
      h('div', { class: 'mini-stats' },
        h('div', h('b', int(sales.length)), h('span', 'POS receipts')),
        h('div', h('b', money(sales.reduce((a, x) => a + saleTotal(x), 0))), h('span', 'POS value'))),
      h('table', { class: 'table' }, h('tbody', staff.map((id) => h('tr',
        h('td', { class: 'strong' }, employeeName(id)),
        h('td', { class: 'muted' }, s.readings.filter((r) => r.attendantId === id).map((r) => nozzleLabel(db.get('nozzles', r.nozzleId))).join(', ')))))),
      s.cashierId && h('div', { class: 'small muted' }, `Shop counter: ${employeeName(s.cashierId)}`),
      h('div', { class: 'row' },
        button({ label: 'View shift', size: 'sm', onClick: () => navigate(`/shifts/${s.id}`) }),
        can('shifts.manage') && button({ label: 'Close shift', size: 'sm', variant: 'primary', onClick: () => navigate(`/shifts/${s.id}/close`) }))),
  });
}

function hourlyCard(t) {
  const labels = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);
  const lw = addDays(t, -7);
  return card({
    title: 'Receipts by hour', sub: `Today against last ${dayName(lw)}`,
    body: lineChart({ labels, series: [
      { name: `Last ${dayName(lw)}`, color: 'var(--text-muted)', values: hourly(lw) },
      { name: 'Today', color: 'var(--primary)', values: hourly(t).slice(0, new Date().getHours() + 1) },
    ], fmt: (v) => money(v, { compact: true }), ariaLabel: 'Hourly receipts today and the same day last week' }),
  });
}

function recentSales() {
  const rows = db.filter('sales', (s) => s.status !== 'void').slice(-8).reverse();
  return card({
    title: 'Recent sales', flush: true,
    actions: [button({ label: 'All sales', size: 'sm', variant: 'ghost', onClick: () => navigate('/sales') })],
    body: table({
      rows, footer: false, pageSize: 8,
      onRowClick: (r) => navigate(`/sales?q=${r.number}`),
      columns: [
        { key: 'number', label: 'Receipt' },
        { key: 'at', label: 'Time', render: (r) => time(r.at) },
        { key: 'type', label: 'Type', render: (r) => (r.type === 'fuel' ? 'Fuel' : 'Shop') },
        { key: 'customerId', label: 'Customer', render: (r) => (r.customerId ? customerName(r.customerId) : 'Walk-in') },
        { key: 'method', label: 'Payment', render: (r) => r.payments.map((p) => methodLabel(p.method)).join(' + ') },
        { key: 'total', label: 'Amount', align: 'right', render: (r) => money(saleTotal(r)) },
      ],
    }),
  });
}
