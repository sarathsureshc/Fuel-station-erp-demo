// Sales history: filters, totals, receipt drawer, reprint and void.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { money, dateTime, litres } from '../../core/format.js';
import { addDays, today, dateOf } from '../../core/time.js';
import { refresh } from '../../core/router.js';
import { pageHeader, card, button, badge, kpi } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { filterBar } from '../../components/widgets.js';
import { openDrawer, promptText, toast, printDoc } from '../../components/overlay.js';
import { toCSV, download } from '../../core/csv.js';
import { saleTotal, saleLitres, voidSale, methodLabel, PAYMENT_METHODS } from '../../services/sales.js';
import { employeeName, customerName } from '../../services/station.js';
import { receiptDoc, receiptView } from './receipt.js';

function openReceipt(sale) {
  const actions = [button({ label: 'Print', icon: 'printer', onClick: () => printDoc(receiptDoc(sale)) })];
  if (sale.status !== 'void' && can('pos.void')) {
    actions.unshift(h('span', { class: 'grow' }, button({
      label: 'Void sale', icon: 'x', variant: 'ghost', onClick: async () => {
        const reason = await promptText({ title: `Void ${sale.number}?`, message: 'The sale is kept for audit and excluded from totals.', okLabel: 'Void sale' });
        if (!reason) return;
        try { voidSale(sale.id, reason); toast(`${sale.number} voided`, 'warning'); d.close(); refresh(); } catch (err) { toast(err.message, 'danger'); }
      },
    })));
  }
  const d = openDrawer({ title: `Receipt ${sale.number}`, body: receiptView(sale), actions });
}

const COLUMNS = [
  { key: 'number', label: 'Receipt', render: (s) => h('span', { class: 'strong' }, s.number) },
  { key: 'at', label: 'Date & time', render: (s) => dateTime(s.at) },
  { key: 'type', label: 'Type', render: (s) => badge(s.type === 'fuel' ? 'Fuel' : 'Shop', s.type === 'fuel' ? 'accent' : 'info') },
  { key: 'attendantId', label: 'Served by', render: (s) => employeeName(s.attendantId) },
  { key: 'customerId', label: 'Customer', render: (s) => (s.customerId ? customerName(s.customerId) : h('span', { class: 'muted' }, 'Walk-in')) },
  { key: 'pay', label: 'Payment', sortable: false, render: (s) => s.payments.map((p) => methodLabel(p.method)).join(' + ') },
  { key: 'status', label: 'Status', render: (s) => (s.status === 'void' ? badge('Void', 'danger') : badge('Done', 'success')) },
  { key: 'litres', label: 'Litres', align: 'right', sort: saleLitres, render: (s) => (s.type === 'fuel' ? litres(saleLitres(s)) : '—'), total: (r) => litres(sum(r.filter((s) => s.status !== 'void'), saleLitres)) },
  { key: 'total', label: 'Amount', align: 'right', sort: saleTotal, render: (s) => h('span', { class: s.status === 'void' ? 'muted' : '' }, money(saleTotal(s))), total: (r) => money(sum(r.filter((s) => s.status !== 'void'), saleTotal)) },
];

export function render(el, _p, query = {}) {
  const state = { q: query.q || '', from: query.q ? '' : addDays(today(), -2), to: '', type: '', method: '', attendantId: '', customerId: '' };
  const host = h('div');
  const kpis = h('div', { class: 'grid kpis k4' });
  const rows = () => db.all('sales').filter((s) => {
    const d = dateOf(s.at);
    if (state.q && !s.number.toLowerCase().includes(state.q.toLowerCase())) return false;
    if ((state.from && d < state.from) || (state.to && d > state.to)) return false;
    if (state.type && s.type !== state.type) return false;
    if (state.method && !s.payments.some((p) => p.method === state.method)) return false;
    return (!state.attendantId || s.attendantId === state.attendantId) && (!state.customerId || s.customerId === state.customerId);
  }).sort((a, b) => b.at.localeCompare(a.at));
  const draw = () => {
    const list = rows();
    const live = list.filter((s) => s.status !== 'void');
    kpis.replaceChildren(
      kpi({ label: 'Receipts', value: String(live.length), icon: 'receipt' }),
      kpi({ label: 'Sales value', value: money(sum(live, saleTotal)), icon: 'trending', tone: 'success' }),
      kpi({ label: 'Fuel litres (POS)', value: litres(sum(live, saleLitres)), icon: 'fuel', tone: 'accent' }),
      kpi({ label: 'Voided', value: String(list.length - live.length), icon: 'x', tone: 'danger' }));
    host.replaceChildren(table({ rows: list, columns: COLUMNS, onRowClick: openReceipt, pageSize: 20 }));
    if (state.q && list.length === 1) openReceipt(list[0]);
  };
  const exportCsv = () => download('sales.csv', toCSV([
    { label: 'Receipt', csv: (s) => s.number }, { label: 'Date', csv: (s) => s.at }, { label: 'Type', csv: (s) => s.type },
    { label: 'Served by', csv: (s) => employeeName(s.attendantId) }, { label: 'Customer', csv: (s) => (s.customerId ? customerName(s.customerId) : '') },
    { label: 'Payment', csv: (s) => s.payments.map((p) => `${p.method}:${p.amount}`).join(' ') }, { label: 'Status', csv: (s) => s.status }, { label: 'Amount', csv: saleTotal },
  ], rows()));
  el.append(
    pageHeader({ title: 'Sales', desc: 'Every POS receipt — fuel, shop and account sales.', actions: [button({ label: 'Export CSV', icon: 'download', onClick: exportCsv })] }),
    kpis,
    card({ flush: true, body: [filterBar({
      search: 'Receipt no…', values: state,
      filters: [
        { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
        { key: 'type', label: 'Types', options: [{ value: 'fuel', label: 'Fuel' }, { value: 'shop', label: 'Shop' }] },
        { key: 'method', label: 'Payments', options: PAYMENT_METHODS.map((m) => ({ value: m.key, label: m.label })) },
        { key: 'attendantId', label: 'Staff', ref: 'employees' },
        { key: 'customerId', label: 'Customers', ref: 'customers' },
      ],
      onChange: (v) => { Object.assign(state, v); draw(); },
    }), host] }),
  );
  draw();
}
