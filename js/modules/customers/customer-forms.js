// Customer-area resource configs and drawers shared by the list and detail pages.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { defineResource } from '../../components/resource.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { button, statList } from '../../components/ui.js';
import { money } from '../../core/format.js';
import { receivePayment, outstanding } from '../../services/credit.js';
import { fuels } from '../../services/station.js';
import { today } from '../../core/time.js';

export const CUSTOMER_RESOURCE = defineResource({
  title: 'Customers', singular: 'customer', collection: 'customers', icon: 'idcard', wide: false,
  permissions: { edit: 'customers.edit' }, defaults: { type: 'company', creditLimit: 5000, termsDays: 15, openingBalance: 0, active: true },
  columns: [], search: ['name'],
  fields: [
    { key: 'name', label: 'Name', required: true, span: 2 },
    { key: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'fleet', label: 'Fleet' }, { value: 'company', label: 'Company' }, { value: 'individual', label: 'Individual' }] },
    { key: 'phone', label: 'Phone' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'taxId', label: 'Tax ID' },
    { key: 'address', label: 'Address', span: 2 },
    { section: 'Credit terms' },
    { key: 'creditLimit', label: 'Credit limit', type: 'money', min: 0, required: true },
    { key: 'termsDays', label: 'Payment terms (days)', type: 'number', min: 0, required: true },
    { key: 'openingBalance', label: 'Opening balance', type: 'money', min: 0 },
    { key: 'active', label: 'Status', type: 'checkbox', checkLabel: 'Active (can buy on credit)' },
  ],
});

export const vehicleResource = (customerId) => defineResource({
  title: 'Vehicles', singular: 'vehicle', collection: 'vehicles', icon: 'truck', permissions: { edit: 'customers.edit' },
  defaults: { customerId, active: true }, search: ['plate'], scope: (r) => r.customerId === customerId,
  beforeSave: (vals) => ({ ...vals, customerId }),
  columns: [
    { key: 'plate', label: 'Plate no.' },
    { key: 'productId', label: 'Fuel', ref: 'products' },
    { key: 'monthlyLimit', label: 'Monthly limit', align: 'right', render: (r) => (r.monthlyLimit ? money(r.monthlyLimit) : '—') },
    { key: 'active', label: 'Active', format: 'bool' },
  ],
  fields: [
    { key: 'plate', label: 'Plate number', required: true },
    { key: 'productId', label: 'Fuel type', type: 'select', required: true, options: () => fuels().map((f) => ({ value: f.id, label: f.name })) },
    { key: 'monthlyLimit', label: 'Monthly limit (optional)', type: 'money', min: 0 },
    { key: 'active', label: 'Status', type: 'checkbox', checkLabel: 'Active' },
  ],
});

export function openPaymentDrawer(customerId, onSaved) {
  const c = db.get('customers', customerId);
  const due = outstanding(customerId);
  const f = form({
    values: { date: today(), amount: due > 0 ? due : null, method: 'bank' },
    fields: [
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'amount', label: 'Amount received', type: 'money', min: 0.01, required: true },
      { key: 'method', label: 'Method', type: 'select', required: true, options: [{ value: 'bank', label: 'Bank transfer' }, { value: 'cheque', label: 'Cheque' }, { value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }] },
      { key: 'ref', label: 'Reference', placeholder: 'Cheque / transfer no.' },
    ],
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    receivePayment({ customerId, ...v });
    toast(`Payment of ${money(v.amount)} recorded`);
    d.close();
    onSaved?.();
  };
  const d = openDrawer({
    title: 'Receive payment', sub: c.name,
    body: h('div', { class: 'stack' }, statList([{ label: 'Outstanding now', value: money(due) }, { label: 'Credit limit', value: money(c.creditLimit) }]), f.el),
    actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Record payment', variant: 'primary', icon: 'check', onClick: save })],
  });
}
