// Receipt rendering (printable 80mm document) and the receipt drawer body.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, dec, dateTime } from '../../core/format.js';
import { docShell } from '../../components/widgets.js';
import { statList, badge } from '../../components/ui.js';
import { saleTotal, lineTotal, methodLabel } from '../../services/sales.js';
import { taxIncluded } from '../../services/calc.js';
import { productName, employeeName, customerName, nozzleLabel } from '../../services/station.js';

const taxOf = (sale) => sale.lines.reduce((a, l) => a + taxIncluded(lineTotal(l), l.taxRate || 0), 0);

function lineRows(sale) {
  return sale.lines.map((l) => h('tr',
    h('td', productName(l.productId), l.nozzleId ? h('div', { class: 'xs muted' }, nozzleLabel(db.get('nozzles', l.nozzleId))) : null),
    h('td', { class: 'num' }, `${dec(l.qty)} × ${money(l.price)}`),
    h('td', { class: 'num' }, money(lineTotal(l)))));
}

export function receiptDoc(sale) {
  const vehicle = sale.vehicleId ? db.get('vehicles', sale.vehicleId) : null;
  return docShell({
    title: sale.status === 'void' ? 'VOID RECEIPT' : 'Tax Receipt', number: sale.number, dateStr: sale.at, receipt: true,
    body: h('div', {},
      h('table', h('tbody', lineRows(sale),
        h('tr', { class: 'total-row' }, h('td', 'Total'), h('td'), h('td', { class: 'num' }, money(saleTotal(sale)))))),
      h('div', `Incl. tax ${money(taxOf(sale))}`),
      sale.payments.map((p) => h('div', `${methodLabel(p.method)}: ${money(p.amount)}`)),
      sale.customerId && h('div', `Account: ${customerName(sale.customerId)}${vehicle ? ` · ${vehicle.plate}` : ''}`),
      h('div', `Served by ${employeeName(sale.attendantId)} · ${dateTime(sale.at)}`),
      h('p', { style: { textAlign: 'center', marginTop: '10px' } }, 'Thank you for fuelling with us!')),
  });
}

export function receiptView(sale) {
  const vehicle = sale.vehicleId ? db.get('vehicles', sale.vehicleId) : null;
  return h('div', { class: 'stack' },
    h('div', { class: 'row between' }, h('div', h('div', { class: 'strong' }, sale.number), h('div', { class: 'xs muted' }, dateTime(sale.at))),
      sale.status === 'void' ? badge('Void', 'danger') : badge(sale.type === 'fuel' ? 'Fuel' : 'Shop', sale.type === 'fuel' ? 'accent' : 'info')),
    h('table', { class: 'table' }, h('thead', h('tr', h('th', 'Item'), h('th', { class: 'num' }, 'Qty × Price'), h('th', { class: 'num' }, 'Amount'))), h('tbody', lineRows(sale))),
    statList([
      { label: 'Tax included', value: money(taxOf(sale)) },
      ...sale.payments.map((p) => ({ label: methodLabel(p.method), value: money(p.amount) })),
      { label: 'Total', value: money(saleTotal(sale)), total: true },
    ]),
    statList([
      { label: 'Served by', value: employeeName(sale.attendantId) },
      sale.customerId && { label: 'Customer', value: customerName(sale.customerId) },
      vehicle && { label: 'Vehicle', value: vehicle.plate },
      sale.odometer && { label: 'Odometer', value: `${sale.odometer} km` },
      sale.invoiceId && { label: 'Invoice', value: db.get('invoices', sale.invoiceId)?.number },
      sale.voidReason && { label: 'Void reason', value: sale.voidReason, tone: 'neg' },
    ]));
}
