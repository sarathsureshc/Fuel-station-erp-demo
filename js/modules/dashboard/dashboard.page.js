// Dashboard: KPIs, sales trends, payment mix, tank levels, active shift, alerts, recent sales.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can, currentUser } from '../../core/auth.js';
import { money, litres, int, shortDate, time, date as fmtDate } from '../../core/format.js';
import { today, addDays } from '../../core/time.js';
import { pageHeader, kpi, card, button, emptyState, avatar, fuelColor, badge } from '../../components/ui.js';
import { barChart, lineChart, donutChart } from '../../components/chart.js';
import { tankGauge } from '../../components/widgets.js';
import { table } from '../../components/table.js';
import { navigate } from '../../core/router.js';
import { fuels, activeTanks, nozzleLabel, employeeName, customerName } from '../../services/station.js';
import { tankStock, daysOfCover } from '../../services/tank.js';
import { currentShift, shiftSales } from '../../services/shift.js';
import { alerts } from '../../services/alerts.js';
import { dayFigures, daySeries, hourly, salesByDate } from '../../services/ops-stats.js';
import { saleTotal, methodLabel } from '../../services/sales.js';
import { openShiftDrawer } from '../shifts/open-shift.js';
import { openDipDrawer, openReceiptDrawer } from '../tanks/tank-forms.js';

const greeting = () => { const h0 = new Date().getHours(); return h0 < 12 ? 'Good morning' : h0 < 18 ? 'Good afternoon' : 'Good evening'; };
const deltaPct = (a, b) => (b ? ((a - b) / b) * 100 : null);

export function render(el) {
  const user = currentUser();
  const limited = user.role === 'cashier';
  const t = today();
  const now = dayFigures(t);
  const y = dayFigures(addDays(t, -1));
  const y2 = dayFigures(addDays(t, -2));
  el.append(
    pageHeader({
      title: `${greeting()}, ${user.name.split(' ')[0]}`,
      desc: `${fmtDate(t)} · Here is what's happening at ${db.settings().stationName}.`,
      actions: quickActions(),
    }),
    kpiRow(now, y, y2, limited),
    h('div', { class: 'grid c2-1' }, salesTrend(t), paymentMix(t)),
    h('div', { class: 'grid c2-1' }, tanksCard(), activeShiftCard()),
    h('div', { class: 'grid c2-1' }, hourlyCard(t), alertsCard()),
    recentSales(),
  );
}

function quickActions() {
  return [
    can('shifts.manage') && button({ label: 'Open shift', icon: 'clock', onClick: () => openShiftDrawer() }),
    can('tanks.dip') && button({ label: 'Record dip', icon: 'droplet', onClick: () => openDipDrawer(() => navigate('/dashboard')) }),
    can('tanks.receive') && button({ label: 'Receive fuel', icon: 'truck', onClick: () => openReceiptDrawer(() => navigate('/dashboard')) }),
    can('pos.use') && button({ label: 'New sale', icon: 'pos', variant: 'primary', onClick: () => navigate('/pos') }),
  ];
}

function kpiRow(now, y, y2, limited) {
  const fuelBits = fuels().map((p) => `${p.code} ${litres(now.fuel.byProduct[p.id]?.litres || 0, { compact: true })}`).join(' · ');
  return h('div', { class: ['grid kpis', limited ? 'k4' : 'k3'] },
    kpi({ label: 'Sales today', value: money(now.total), icon: 'trending', hint: `${now.fuel.estimated ? 'Live estimate · ' : ''}Yesterday ${money(y.total)}` }),
    kpi({ label: 'Fuel sold today', value: litres(now.fuel.litres), icon: 'fuel', tone: 'accent', hint: fuelBits }),
    kpi({ label: 'Shop sales today', value: money(now.shopAmount), icon: 'store', tone: 'info', hint: `${int(salesByDate(today()).filter((s) => s.type === 'shop').length)} receipts` }),
    kpi({ label: 'Credit sales today', value: money(now.credit), icon: 'idcard', tone: 'danger', hint: 'Fleet & account customers' }),
    !limited && kpi({ label: 'Yesterday sales', value: money(y.total), icon: 'chart', delta: deltaPct(y.total, y2.total) }),
    !limited && kpi({ label: 'Gross margin (yesterday)', value: money(y.margin), icon: 'wallet', tone: 'success', delta: deltaPct(y.margin, y2.margin) }),
  );
}

function salesTrend(t) {
  const series = daySeries(14, t);
  const labels = series.map((d) => shortDate(d.date));
  const fuelSeries = fuels().map((p) => ({ name: p.name, color: fuelColor(p), values: series.map((d) => d.fuel.byProduct[p.id]?.amount || 0) }));
  const shop = { name: 'Shop', color: 'var(--series-4)', values: series.map((d) => d.shopAmount) };
  const total = series.reduce((a, d) => a + d.total, 0);
  return card({
    title: 'Sales — last 14 days', sub: `${money(total, { compact: true })} total · today is a live estimate`,
    actions: [button({ label: 'Reports', size: 'sm', variant: 'ghost', icon: 'chart', onClick: () => navigate('/reports') })],
    body: barChart({ labels, series: [...fuelSeries, shop], fmt: (v) => money(v, { compact: true }), ariaLabel: 'Daily sales by fuel for 14 days' }),
  });
}

function paymentMix(t) {
  const days = daySeries(7, addDays(t, -1));
  const sum = (fn) => days.reduce((a, d) => a + fn(d), 0);
  const items = [
    { label: 'Cash', value: sum((d) => d.cash), color: 'var(--success)' },
    { label: 'Card', value: sum((d) => d.nonCash.card), color: 'var(--primary)' },
    { label: 'Mobile / UPI', value: sum((d) => d.nonCash.mobile), color: 'var(--series-3)' },
    { label: 'Fleet & credit', value: sum((d) => d.nonCash.fleet + d.nonCash.credit), color: 'var(--accent)' },
  ];
  const total = items.reduce((a, i) => a + i.value, 0);
  return card({ title: 'Payment mix', sub: 'Last 7 days', body: donutChart({ items, fmt: (v) => money(v, { compact: true }), center: { value: money(total, { compact: true }), label: '7-day sales' } }) });
}

function tanksCard() {
  const tanks = activeTanks();
  return card({
    title: 'Tank levels', sub: 'Book stock since last dip',
    actions: [button({ label: 'Wet stock', size: 'sm', variant: 'ghost', icon: 'cylinder', onClick: () => navigate('/tanks') })],
    body: h('div', { class: 'tanks' }, tanks.map((tank) => {
      const cover = daysOfCover(tank);
      return h('div', { class: 'stack tight', style: { alignItems: 'center' } },
        tankGauge({ tank, stock: tankStock(tank), onClick: () => navigate(`/tanks/${tank.id}`) }),
        cover !== null && h('span', { class: ['xs', cover < 2 ? 'neg strong' : 'muted'] }, `≈ ${cover.toFixed(1)} days of cover`));
    })),
  });
}

function activeShiftCard() {
  const s = currentShift();
  if (!s) {
    return card({ title: 'Active shift', body: emptyState({ icon: 'clock', title: 'No shift is open', text: 'Open a shift to start selling fuel.', action: can('shifts.manage') && button({ label: 'Open shift', variant: 'primary', icon: 'play', onClick: () => openShiftDrawer() }) }) });
  }
  const sales = shiftSales(s.id);
  const staff = [...new Set(s.readings.map((r) => r.attendantId))];
  const hours = ((Date.now() - new Date(s.openedAt)) / 3600000).toFixed(1);
  return card({
    title: `${s.template} shift · ${s.number}`, sub: `Opened ${time(s.openedAt)} · ${hours} h running`,
    actions: [badge('Open', 'success')],
    body: h('div', { class: 'stack' },
      h('div', { class: 'mini-stats' },
        h('div', h('b', int(sales.length)), h('span', 'POS receipts')),
        h('div', h('b', money(sales.reduce((a, x) => a + saleTotal(x), 0))), h('span', 'POS value')),
        h('div', h('b', int(s.readings.length)), h('span', 'Nozzles'))),
      h('div', { class: 'stack tight' }, staff.map((id) => h('div', { class: 'row' }, avatar(employeeName(id)),
        h('div', { class: 'grow' }, h('div', { class: 'strong small' }, employeeName(id)),
          h('div', { class: 'xs muted' }, s.readings.filter((r) => r.attendantId === id).map((r) => nozzleLabel(db.get('nozzles', r.nozzleId))).join(', ')))))),
      s.cashierId && h('div', { class: 'row small muted' }, icon('store', 16), `Shop counter: ${employeeName(s.cashierId)}`),
      h('div', { class: 'row' },
        button({ label: 'View shift', size: 'sm', onClick: () => navigate(`/shifts/${s.id}`) }),
        can('shifts.manage') && button({ label: 'Close shift', size: 'sm', variant: 'primary', icon: 'stop', onClick: () => navigate(`/shifts/${s.id}/close`) }))),
  });
}

function hourlyCard(t) {
  const labels = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}h`);
  return card({
    title: 'Hourly POS activity', sub: 'Recorded receipts value · today vs yesterday',
    body: lineChart({ labels, series: [
      { name: 'Yesterday', color: 'var(--text-muted)', values: hourly(addDays(t, -1)) },
      { name: 'Today', color: 'var(--primary)', values: hourly(t).map((v, i) => (i <= new Date().getHours() ? v : 0)) },
    ], fmt: (v) => money(v, { compact: true }), ariaLabel: 'Hourly sales today and yesterday' }),
  });
}

function alertsCard() {
  const list = alerts();
  const body = list.length ? h('div', {}, list.slice(0, 7).map((a) => h('a', { class: 'alert-item', href: `#${a.to}`, style: { color: 'inherit', textDecoration: 'none' } },
    h('span', { class: ['alert-ico', a.tone] }, icon(a.icon, 16)),
    h('div', { class: 'grow' }, h('div', { class: 'strong small' }, a.title), h('div', { class: 'xs muted' }, a.text)))))
    : emptyState({ icon: 'checkCircle', title: 'All clear', text: 'No issues need attention.' });
  return card({ title: 'Needs attention', sub: `${list.length} alerts`, flush: true, body });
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
        { key: 'type', label: 'Type', render: (r) => badge(r.type === 'fuel' ? 'Fuel' : 'Shop', r.type === 'fuel' ? 'accent' : 'info') },
        { key: 'customerId', label: 'Customer', render: (r) => (r.customerId ? customerName(r.customerId) : 'Walk-in') },
        { key: 'method', label: 'Payment', render: (r) => r.payments.map((p) => methodLabel(p.method)).join(' + ') },
        { key: 'total', label: 'Amount', align: 'right', render: (r) => money(saleTotal(r)) },
      ],
    }),
  });
}
