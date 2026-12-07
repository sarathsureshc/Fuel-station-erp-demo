// Day close: checklist, frozen day summary, lock the date; history of closed days.
import { h, icon } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { money, date, dateTime, litres, pct } from '../../core/format.js';
import { pageHeader, kpi, card, button, badge, statusBadge, statList } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { confirm, toast } from '../../components/overlay.js';
import { dayChecklist, closeDay, closedUntil, isLocked } from '../../services/day-close.js';
import { shiftTotals } from '../../services/shift.js';
import { reconciliation } from '../../services/tank.js';
import { employeeName, userName, productName } from '../../services/station.js';
import { round2, sumBy } from '../../services/calc.js';
import { addDays, today } from '../../core/time.js';

const LINKS = { shifts: '/shifts', dips: '/tanks', deposit: '/accounts?tab=bank' };

export function daySnapshot(date) {
  const shifts = db.filter('shifts', (s) => s.date === date && s.status !== 'open');
  const totals = shifts.map((s) => ({ s, t: shiftTotals(s) }));
  const recon = db.filter('tanks', (t) => t.active !== false).map((t) => ({ tank: t, ...reconciliation(t.id, date) }));
  const shorts = totals.flatMap(({ s, t }) => t.perEmployee.filter((p) => p.variance !== null && Math.abs(p.variance) >= 5).map((p) => ({ ...p, shift: s.number })));
  return {
    shifts: shifts.length, litres: round2(sumBy(totals, ({ t }) => t.litres)), fuelSales: round2(sumBy(totals, ({ t }) => t.fuelAmount)),
    shopSales: round2(sumBy(totals, ({ t }) => t.shopAmount)), sales: round2(sumBy(totals, ({ t }) => t.total)),
    cash: round2(sumBy(totals, ({ t }) => t.countedCash || 0)), cashVariance: round2(sumBy(totals, ({ t }) => t.variance || 0)),
    nonCash: round2(sumBy(totals, ({ t }) => t.nonCashTotal)),
    variances: recon.map((r) => ({ tank: r.tank.code, product: productName(r.tank.productId), variance: r.variance, pct: r.pct, status: r.status })),
    shorts: shorts.map((p) => ({ employee: employeeName(p.employeeId), shift: p.shift, variance: p.variance })),
  };
}

function checklistCard(d, items) {
  return card({
    title: 'Closing checklist', sub: date(d), flush: true,
    body: h('div', { class: 'checklist' }, items.map((c) => h('div', { class: 'check-item' },
      h('span', { class: ['check-dot', c.ok ? 'ok' : c.optional ? 'opt' : 'bad'] }, icon(c.ok ? 'check' : c.optional ? 'info' : 'x', 16)),
      h('div', { class: 'grow' }, h('div', { class: 'strong' }, c.label), h('div', { class: 'xs muted' }, c.detail)),
      !c.ok && button({ label: 'Open', size: 'sm', icon: 'chevronRight', onClick: () => navigate(LINKS[c.key]) })))),
  });
}

function summaryCard(snap) {
  return card({
    title: 'Day summary', sub: 'Frozen into the day record when closed',
    body: h('div', { class: 'stack' },
      statList([
        { label: 'Shifts', value: snap.shifts }, { label: 'Fuel sold', value: litres(snap.litres) },
        { label: 'Fuel sales', value: money(snap.fuelSales) }, { label: 'Shop sales', value: money(snap.shopSales) },
        { label: 'Card / mobile / credit', value: money(snap.nonCash) },
        { label: 'Cash collected', value: money(snap.cash) },
        { label: 'Cash short / excess', value: money(snap.cashVariance, { sign: true }), tone: snap.cashVariance < 0 ? 'neg' : 'up' },
        { label: 'Total sales', value: money(snap.sales), total: true },
      ]),
      snap.shorts.length ? h('div', { class: 'stack tight' }, h('h3', 'Staff cash differences'), snap.shorts.map((s) => h('div', { class: 'row between small' }, h('span', `${s.employee} · ${s.shift}`), h('span', { class: s.variance < 0 ? 'neg strong' : 'up strong' }, money(s.variance, { sign: true }))))) : null),
  });
}

function varianceCard(snap) {
  return card({
    title: 'Wet-stock reconciliation', sub: 'Closing dip vs book stock', flush: true,
    body: table({
      rows: snap.variances, footer: false,
      columns: [
        { key: 'tank', label: 'Tank', render: (r) => `${r.tank} · ${r.product}` },
        { key: 'variance', label: 'Variance', align: 'right', render: (r) => (r.variance === null ? '—' : h('span', { class: r.variance < 0 ? 'neg' : 'up' }, litres(r.variance))) },
        { key: 'pct', label: '%', align: 'right', render: (r) => (r.pct === null ? '—' : pct(r.pct, 2)) },
        { key: 'status', label: 'Status', render: (r) => (r.status === 'ok' ? badge('Within tolerance', 'success') : r.status === 'out' ? badge('Investigate', 'danger') : badge('Awaiting dip', 'warning')) },
      ],
    }),
  });
}

function historyCard() {
  return card({
    title: 'Closed days', flush: true,
    body: table({
      rows: db.all('dayCloses'), sortKey: 'date', pageSize: 10,
      columns: [
        { key: 'date', label: 'Business date', render: (r) => h('span', { class: 'row' }, icon('lock', 14), date(r.date)) },
        { key: 'litres', label: 'Litres', align: 'right', sort: (r) => r.snapshot?.litres, render: (r) => litres(r.snapshot?.litres) },
        { key: 'sales', label: 'Sales', align: 'right', sort: (r) => r.snapshot?.sales, render: (r) => money(r.snapshot?.sales), total: (all) => money(sum(all, (r) => r.snapshot?.sales)) },
        { key: 'cash', label: 'Cash', align: 'right', sort: (r) => r.snapshot?.cash, render: (r) => money(r.snapshot?.cash) },
        { key: 'closedBy', label: 'Closed by', render: (r) => userName(r.closedBy) },
        { key: 'closedAt', label: 'Closed at', render: (r) => dateTime(r.closedAt) },
      ],
    }),
  });
}

export function render(el, _params, query) {
  const firstOpen = addDays(closedUntil() || addDays(today(), -2), 1);
  const d = query.date || firstOpen;
  const items = dayChecklist(d);
  const snap = daySnapshot(d);
  const locked = isLocked(d);
  const ready = items.every((c) => c.ok || c.optional);
  const doClose = async () => {
    if (!(await confirm({ title: `Close ${date(d)}?`, message: 'All sales, shifts, dips and expenses on or before this date become read-only.', okLabel: 'Close day' }))) return;
    try {
      closeDay(d, { litres: snap.litres, sales: snap.sales, cash: snap.cash, cashVariance: snap.cashVariance, variances: snap.variances });
      toast(`${date(d)} closed and locked`);
      navigate('/day-close');
    } catch (err) { toast(err.message, 'danger'); }
  };
  const picker = h('input', { class: 'input', type: 'date', value: d, max: today(), 'aria-label': 'Business date', style: { width: 'auto' }, onChange: (e) => navigate(`/day-close?date=${e.target.value}`) });
  el.append(
    pageHeader({
      title: 'Day Close', desc: 'Reconcile and lock a business day. Closed days are read-only everywhere.',
      actions: [picker, locked ? statusBadge('closed') : can('dayclose.do') && button({ label: 'Close day', icon: 'lock', variant: 'primary', disabled: !ready, title: ready ? '' : 'Complete the checklist first', onClick: doClose })],
    }),
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Last closed day', value: closedUntil() ? date(closedUntil()) : '—', icon: 'lock' }),
      kpi({ label: 'Selected day', value: date(d), icon: 'calendar', tone: locked ? 'success' : 'info', hint: locked ? 'Closed' : ready ? 'Ready to close' : 'Checklist incomplete' }),
      kpi({ label: 'Day sales', value: money(snap.sales), icon: 'trending', tone: 'accent', hint: litres(snap.litres) }),
      kpi({ label: 'Cash difference', value: money(snap.cashVariance, { sign: true }), icon: 'cash', tone: snap.cashVariance < -20 ? 'danger' : 'success' })),
    h('div', { class: 'grid c2' }, h('div', { class: 'stack' }, checklistCard(d, items), varianceCard(snap)), summaryCard(snap)),
    historyCard(),
  );
}
