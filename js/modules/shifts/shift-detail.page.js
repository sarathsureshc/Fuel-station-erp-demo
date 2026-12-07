// Shift detail: readings, settlement per employee, payment split, POS receipts; approve and print.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money, litres, dec, date as fmtDate, time, dateTime } from '../../core/format.js';
import { navigate, refresh } from '../../core/router.js';
import { pageHeader, kpi, card, button, statusBadge, fuelChip, statList, emptyState, badge } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { toast, confirm, printDoc } from '../../components/overlay.js';
import { docShell } from '../../components/widgets.js';
import { nozzleLabel, employeeName, userName, productById } from '../../services/station.js';
import { shiftTotals, shiftSales, approveShift } from '../../services/shift.js';
import { saleTotal, methodLabel } from '../../services/sales.js';
import { varianceBadge } from './shifts.page.js';

const readingColumns = (open) => [
  { key: 'nozzle', label: 'Nozzle', render: (r) => h('span', { class: 'strong' }, nozzleLabel(db.get('nozzles', r.nozzleId))) },
  { key: 'product', label: 'Product', render: (r) => fuelChip(productById(r.productId)) },
  { key: 'attendant', label: 'Attendant', render: (r) => employeeName(r.attendantId) },
  { key: 'opening', label: 'Opening', align: 'right', render: (r) => dec(r.opening) },
  { key: 'closing', label: 'Closing', align: 'right', render: (r) => (r.closing === null ? h('span', { class: 'muted' }, open ? 'running' : '—') : dec(r.closing)) },
  { key: 'testLitres', label: 'Test', align: 'right', render: (r) => dec(r.testLitres) },
  { key: 'litres', label: 'Litres', align: 'right', render: (r) => litres(r.litres), total: (rows) => litres(sum(rows, (r) => r.litres)) },
  { key: 'price', label: 'Price', align: 'right', render: (r) => money(r.price) },
  { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount), total: (rows) => money(sum(rows, (r) => r.amount)) },
];

const settleColumns = [
  { key: 'employeeId', label: 'Employee', render: (p) => h('span', { class: 'strong' }, employeeName(p.employeeId)) },
  { key: 'fuelAmount', label: 'Fuel', align: 'right', render: (p) => money(p.fuelAmount), total: (r) => money(sum(r, (p) => p.fuelAmount)) },
  { key: 'shopAmount', label: 'Shop', align: 'right', render: (p) => money(p.shopAmount), total: (r) => money(sum(r, (p) => p.shopAmount)) },
  { key: 'nonCash', label: 'Card / mobile / credit', align: 'right', render: (p) => money(p.nonCash), total: (r) => money(sum(r, (p) => p.nonCash)) },
  { key: 'expected', label: 'Expected cash', align: 'right', render: (p) => money(p.expected), total: (r) => money(sum(r, (p) => p.expected)) },
  { key: 'counted', label: 'Counted', align: 'right', render: (p) => (p.counted === null ? '—' : money(p.counted)), total: (r) => money(sum(r, (p) => p.counted || 0)) },
  { key: 'variance', label: 'Result', align: 'right', render: (p) => varianceBadge(p.variance) },
];

// Simple printable table: first column text, others right-aligned.
export const printTable = (heads, rows) => h('table',
  h('thead', h('tr', heads.map((x, i) => h('th', { class: i ? 'num' : '' }, x)))),
  h('tbody', rows.map((r) => h('tr', r.map((c, i) => h('td', { class: i ? 'num' : '' }, c))))));

function printReport(shift, t) {
  printDoc(docShell({ station: db.settings(),
    title: 'Shift report', number: shift.number, dateStr: shift.date,
    body: h('div', {},
      h('p', `${shift.template} shift, ${dateTime(shift.openedAt)} → ${dateTime(shift.closedAt)}, Status: ${shift.status}`),
      printTable(['Nozzle', 'Attendant', 'Opening', 'Closing', 'Test', 'Litres', 'Amount'], [
        ...t.perNozzle.map((r) => [nozzleLabel(db.get('nozzles', r.nozzleId)), employeeName(r.attendantId), dec(r.opening), dec(r.closing), dec(r.testLitres), dec(r.litres), money(r.amount)]),
        ['Total', '', '', '', '', dec(t.litres), money(t.fuelAmount)],
      ]),
      printTable(['Employee', 'Expected', 'Counted', 'Variance'], t.perEmployee.map((p) => [employeeName(p.employeeId), money(p.expected), money(p.counted), money(p.variance)])),
      h('p', `Fuel ${money(t.fuelAmount)}, Shop ${money(t.shopAmount)}, Non-cash ${money(t.nonCashTotal)}, Expected cash ${money(t.expectedCash)}, Counted ${money(t.countedCash)}`),
      h('div', { class: 'sig' }, h('span', 'Cashier'), h('span', 'Manager'))),
  }));
}

export function render(el, { id }) {
  const shift = db.get('shifts', id);
  if (!shift) { el.append(emptyState({ title: 'Shift not found' })); return; }
  const t = shiftTotals(shift);
  const open = shift.status === 'open';
  const approve = async () => {
    if (!(await confirm({ title: `Approve ${shift.number}?`, message: 'Totals will be frozen and the shift becomes read-only.', okLabel: 'Approve' }))) return;
    try { approveShift(shift.id); toast(`${shift.number} approved`); refresh(); } catch (err) { toast(err.message, 'danger'); }
  };
  el.append(
    pageHeader({
      crumbs: h('a', { href: '#/shifts' }, '← Shifts'), title: h('span', { class: 'row' }, `${shift.template} shift ${shift.number}`, statusBadge(shift.status)),
      desc: `${fmtDate(shift.date)}, opened ${time(shift.openedAt)} by ${userName(shift.openedBy)}${shift.closedAt ? `, closed ${time(shift.closedAt)}` : ''}${shift.approvedAt ? `, approved by ${userName(shift.approvedBy)}` : ''}`,
      actions: [
        !open && button({ label: 'Print report', icon: 'printer', onClick: () => printReport(shift, t) }),
        open && can('pos.use') && button({ label: 'Go to POS', icon: 'pos', onClick: () => navigate('/pos') }),
        open && can('shifts.manage') && button({ label: 'Close shift', icon: 'stop', variant: 'primary', onClick: () => navigate(`/shifts/${shift.id}/close`) }),
        shift.status === 'pending' && can('shifts.approve') && button({ label: 'Approve shift', icon: 'check', variant: 'success', onClick: approve }),
      ],
    }),
    h('div', { class: 'grid kpis k3' },
      kpi({ label: 'Fuel sold', value: open ? 'Running' : litres(t.litres), icon: 'fuel', tone: 'accent', hint: open ? 'Known at closing readings' : money(t.fuelAmount) }),
      kpi({ label: 'Shop sales', value: money(t.shopAmount), icon: 'store', tone: 'info' }),
      kpi({ label: 'Non-cash collected', value: money(t.nonCashTotal), icon: 'card', hint: `Card ${money(t.nonCash.card)}, Mobile ${money(t.nonCash.mobile)}, Credit ${money(t.nonCash.credit + t.nonCash.fleet)}` }),
      !open && kpi({ label: 'Expected cash', value: money(t.expectedCash), icon: 'cash', tone: 'success' }),
      !open && kpi({ label: 'Counted cash', value: money(t.countedCash), icon: 'wallet' }),
      !open && kpi({ label: 'Cash result', value: t.variance === null ? '—' : money(t.variance, { sign: true }), icon: 'alert', tone: (t.variance || 0) < 0 ? 'danger' : 'success' })),
    card({ title: 'Meter readings', sub: 'Litres = closing − opening − test litres (returned to tank)', flush: true, body: table({ rows: t.perNozzle, columns: readingColumns(open), footer: !open, pageSize: 20 }) }),
    h('div', { class: 'grid c2-1' },
      card({ title: 'Cash settlement by employee', flush: true, body: open ? emptyState({ icon: 'cash', title: 'Settlement after closing', text: 'Cash is counted per employee when the shift closes.' }) : table({ rows: t.perEmployee, columns: settleColumns }) }),
      card({ title: 'Shift summary', body: statList([
        { label: 'Opening float', value: money(shift.openingFloat) },
        { label: 'Fuel (meters)', value: open ? '—' : money(t.fuelAmount) },
        { label: 'Shop', value: money(t.shopAmount) },
        { label: 'Card', value: money(t.nonCash.card) },
        { label: 'Mobile / UPI', value: money(t.nonCash.mobile) },
        { label: 'Fleet & credit', value: money(t.nonCash.fleet + t.nonCash.credit) },
        { label: 'POS receipts', value: String(t.salesCount) },
        !open && { label: 'Total sales', value: money(t.total), total: true },
      ]) })),
    salesCard(shift),
  );
}

function salesCard(shift) {
  const rows = shiftSales(shift.id).slice().reverse();
  return card({
    title: 'POS receipts', sub: `${rows.length} recorded in this shift`, flush: true,
    body: table({
      rows, pageSize: 10, onRowClick: (s) => navigate(`/sales?q=${s.number}`),
      columns: [
        { key: 'number', label: 'Receipt' },
        { key: 'at', label: 'Time', render: (s) => time(s.at) },
        { key: 'type', label: 'Type', render: (s) => badge(s.type === 'fuel' ? 'Fuel' : 'Shop', s.type === 'fuel' ? 'accent' : 'info') },
        { key: 'attendantId', label: 'Served by', render: (s) => employeeName(s.attendantId) },
        { key: 'pay', label: 'Payment', render: (s) => s.payments.map((p) => methodLabel(p.method)).join(' + ') },
        { key: 'total', label: 'Amount', align: 'right', sort: saleTotal, render: (s) => money(saleTotal(s)), total: (r) => money(sum(r, saleTotal)) },
      ],
    }),
  });
}
