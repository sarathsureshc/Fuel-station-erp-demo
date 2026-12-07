// Resource configs for station master data (used by the Station Setup page).
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { money, litres, qty } from '../../core/format.js';
import { defineResource } from '../shared/resource.js';
import { badge, fuelChip } from '../../components/ui.js';
import { openModal } from '../../components/overlay.js';
import { cylinderCalibration } from '../../services/calc.js';
import { fuels, productById } from '../../services/station.js';

const EDIT = { edit: 'setup.edit' };
const ACTIVE = { key: 'active', label: 'Status', type: 'checkbox', checkLabel: 'Active' };
const activeCol = { key: 'active', label: 'Status', render: (r) => (r.active === false ? badge('Inactive') : badge('Active', 'success')) };
const fuelOptions = () => fuels().map((f) => ({ value: f.id, label: f.name }));
const KIND_TONE = { fuel: 'primary', lube: 'accent', shop: 'info' };

export const PRODUCTS = defineResource({
  title: 'Products', singular: 'product', collection: 'products', icon: 'box', permissions: EDIT, wide: true,
  search: ['name', 'code'], filters: ['kind'], defaults: { kind: 'shop', taxRate: 10, unit: 'pc', active: true, stockQty: 0, reorderLevel: 10 },
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Name', render: (r) => (r.kind === 'fuel' ? fuelChip(productById(r.id)) : r.name) },
    { key: 'kind', label: 'Type', render: (r) => badge(r.kind, KIND_TONE[r.kind]) },
    { key: 'category', label: 'Category' },
    { key: 'price', label: 'Price', align: 'right', format: 'money' },
    { key: 'cost', label: 'Cost (WAC)', align: 'right', render: (r) => money(r.cost) },
    { key: 'taxRate', label: 'Tax', align: 'right', render: (r) => `${r.taxRate}%` },
    activeCol,
  ],
  fields: [
    { key: 'code', label: 'Code', required: true },
    { key: 'name', label: 'Name', required: true },
    { key: 'kind', label: 'Type', type: 'select', required: true, options: [{ value: 'fuel', label: 'Fuel' }, { value: 'lube', label: 'Lubricant' }, { value: 'shop', label: 'Shop item' }] },
    { key: 'category', label: 'Category', required: true },
    { key: 'unit', label: 'Unit', required: true },
    { key: 'color', label: 'Fuel colour', type: 'select', options: ['unleaded', 'premium', 'diesel', 'cng', 'other'], hint: 'Fuels only' },
    { key: 'price', label: 'Selling price (incl. tax)', type: 'money', min: 0, required: true },
    { key: 'cost', label: 'Cost', type: 'money', min: 0, required: true },
    { key: 'taxRate', label: 'Tax rate %', type: 'number', min: 0, max: 50, required: true },
    { key: 'reorderLevel', label: 'Reorder level', type: 'number', min: 0, hint: 'Shop items only' },
    ACTIVE,
  ],
});

function showCalibration(tank) {
  openModal({
    title: `Calibration chart, ${tank.code}`, wide: true,
    body: h('div', { class: 'stack tight' },
      h('p', { class: 'small muted' }, `Horizontal cylinder ${tank.diameterMm} mm diameter, ${litres(tank.capacity)}. Dips are converted by linear interpolation.`),
      h('div', { class: 'calib' }, (tank.calibration || []).map((c) => h('span', h('b', `${c.mm} mm`), litres(c.litres))))),
  });
}

export const TANKS = defineResource({
  title: 'Tanks', singular: 'tank', collection: 'tanks', icon: 'cylinder', permissions: EDIT,
  search: ['code'], defaults: { capacity: 20000, diameterMm: 2400, lowPct: 25, safeFillPct: 95, active: true },
  beforeSave: (v) => ({ ...v, calibration: cylinderCalibration(v.capacity, v.diameterMm) }),
  columns: [
    { key: 'code', label: 'Tank' },
    { key: 'productId', label: 'Product', render: (r) => fuelChip(productById(r.productId)) },
    { key: 'capacity', label: 'Capacity', align: 'right', render: (r) => litres(r.capacity) },
    { key: 'diameterMm', label: 'Diameter', align: 'right', render: (r) => `${r.diameterMm} mm` },
    { key: 'lowPct', label: 'Low alert', align: 'right', render: (r) => `${r.lowPct}%` },
    { key: 'calibration', label: 'Calibration', sortable: false, render: (r) => h('button', { class: 'btn btn-ghost btn-sm', onClick: (e) => { e.stopPropagation(); showCalibration(r); } }, `${r.calibration?.length || 0} points`) },
    activeCol,
  ],
  fields: [
    { key: 'code', label: 'Tank code', required: true },
    { key: 'productId', label: 'Fuel', type: 'select', required: true, options: fuelOptions },
    { key: 'capacity', label: 'Capacity (L)', type: 'number', min: 1000, required: true },
    { key: 'diameterMm', label: 'Diameter (mm)', type: 'number', min: 500, required: true, hint: 'Used to generate the calibration chart' },
    { key: 'lowPct', label: 'Low-level alert %', type: 'number', min: 1, max: 90, required: true },
    { key: 'safeFillPct', label: 'Safe fill %', type: 'number', min: 50, max: 100, required: true },
    ACTIVE,
  ],
});

export const DISPENSERS = defineResource({
  title: 'Dispensers', singular: 'dispenser', collection: 'dispensers', icon: 'fuel', permissions: EDIT, search: ['code'], defaults: { active: true },
  columns: [{ key: 'code', label: 'Code' }, { key: 'make', label: 'Make / model' }, { key: 'nozzles', label: 'Nozzles', align: 'right', render: (r) => db.filter('nozzles', (n) => n.dispenserId === r.id).length }, activeCol],
  fields: [{ key: 'code', label: 'Code', required: true }, { key: 'make', label: 'Make / model' }, ACTIVE],
});

const tankLabel = (t) => `${t.code}, ${db.get('products', t.productId)?.name || ''}`;
export const NOZZLES = defineResource({
  title: 'Nozzles', singular: 'nozzle', collection: 'nozzles', icon: 'droplet', permissions: EDIT, filters: ['dispenserId'], defaults: { active: true, totaliser: 0 },
  sortKey: 'number',
  columns: [
    { key: 'dispenserId', label: 'Dispenser', ref: 'dispensers' },
    { key: 'number', label: 'Nozzle', render: (r) => `N${r.number}` },
    { key: 'tankId', label: 'Tank', render: (r) => { const t = db.get('tanks', r.tankId); return t ? tankLabel(t) : '—'; } },
    { key: 'product', label: 'Fuel', sortable: false, render: (r) => fuelChip(productById(db.get('tanks', r.tankId)?.productId)) },
    { key: 'totaliser', label: 'Totaliser', align: 'right', render: (r) => qty(r.totaliser) },
    activeCol,
  ],
  fields: [
    { key: 'dispenserId', label: 'Dispenser', type: 'select', ref: 'dispensers', refLabel: (d) => d.code, required: true },
    { key: 'number', label: 'Nozzle number', type: 'number', min: 1, required: true },
    { key: 'tankId', label: 'Draws from tank', type: 'select', ref: 'tanks', refLabel: tankLabel, required: true },
    { key: 'totaliser', label: 'Current totaliser reading', type: 'number', min: 0, required: true },
    ACTIVE,
  ],
});

export const PAYMENT_METHODS = defineResource({
  title: 'Payment methods', singular: 'payment method', collection: 'paymentMethods', icon: 'card', permissions: EDIT, deletable: false,
  columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }, activeCol],
  fields: [{ key: 'code', label: 'Code', readonly: true }, { key: 'name', label: 'Display name', required: true }, ACTIVE],
});

export const EXPENSE_CATEGORIES = defineResource({
  title: 'Expense categories', singular: 'category', collection: 'expenseCategories', icon: 'file', permissions: EDIT, search: ['name'],
  columns: [{ key: 'name', label: 'Category' }, { key: 'recurring', label: 'Recurring', format: 'bool' }, { key: 'defaultAmount', label: 'Monthly amount', align: 'right', render: (r) => (r.recurring ? money(r.defaultAmount) : '—') }],
  fields: [{ key: 'name', label: 'Name', required: true }, { key: 'recurring', label: 'Recurring', type: 'checkbox', checkLabel: 'Posted every month' }, { key: 'defaultAmount', label: 'Monthly amount', type: 'money', min: 0 }],
});

export const LEAVE_TYPES = defineResource({
  title: 'Leave types', singular: 'leave type', collection: 'leaveTypes', icon: 'plane', permissions: EDIT,
  columns: [{ key: 'name', label: 'Leave type' }, { key: 'yearlyQuota', label: 'Days / year', align: 'right' }, { key: 'paid', label: 'Paid', format: 'bool' }, { key: 'carryForward', label: 'Carry forward', format: 'bool' }],
  fields: [{ key: 'name', label: 'Name', required: true }, { key: 'yearlyQuota', label: 'Days per year', type: 'number', min: 0, required: true }, { key: 'paid', label: 'Paid', type: 'checkbox', checkLabel: 'Paid leave' }, { key: 'carryForward', label: 'Carry forward', type: 'checkbox', checkLabel: 'Unused days carry forward' }],
});

export const HOLIDAYS = defineResource({
  title: 'Public holidays', singular: 'holiday', collection: 'holidays', icon: 'calendar', permissions: EDIT, sortKey: 'date',
  columns: [{ key: 'date', label: 'Date', format: 'date' }, { key: 'name', label: 'Holiday' }],
  fields: [{ key: 'date', label: 'Date', type: 'date', required: true }, { key: 'name', label: 'Name', required: true }],
});

const RULE_TYPES = [{ value: 'perLitre', label: 'Per litre above daily threshold' }, { value: 'pctShop', label: '% of shop sales' }, { value: 'targetBonus', label: 'Fixed bonus on monthly target' }];
export const INCENTIVES = defineResource({
  title: 'Incentive rules', singular: 'incentive rule', collection: 'incentiveRules', icon: 'award', permissions: EDIT, defaults: { active: true, period: 'day' },
  beforeSave: (v) => ({ ...v, appliesTo: String(v.appliesTo || '').split(',').map((s) => s.trim()).filter(Boolean) }),
  columns: [
    { key: 'name', label: 'Rule' },
    { key: 'type', label: 'Type', render: (r) => RULE_TYPES.find((t) => t.value === r.type)?.label || r.type },
    { key: 'threshold', label: 'Threshold', align: 'right' },
    { key: 'rate', label: 'Rate', align: 'right', render: (r) => (r.type === 'pctShop' ? `${r.rate}%` : money(r.rate)) },
    { key: 'appliesTo', label: 'Applies to', render: (r) => (r.appliesTo || []).join(', ') },
    activeCol,
  ],
  fields: [
    { key: 'name', label: 'Name', required: true, span: 2 },
    { key: 'type', label: 'Type', type: 'select', required: true, options: RULE_TYPES },
    { key: 'period', label: 'Period', type: 'select', required: true, options: ['day', 'month'] },
    { key: 'threshold', label: 'Threshold (litres or amount)', type: 'number', min: 0 },
    { key: 'rate', label: 'Rate', type: 'number', min: 0, required: true, hint: 'Per litre amount, % or bonus amount' },
    { key: 'appliesTo', label: 'Applies to designations', span: 2, hint: 'Comma separated, e.g. Attendant, Helper' },
    ACTIVE,
  ],
});

export const BANK_ACCOUNTS = defineResource({
  title: 'Bank accounts', singular: 'bank account', collection: 'bankAccounts', icon: 'bank', permissions: EDIT,
  columns: [{ key: 'name', label: 'Account' }, { key: 'bank', label: 'Bank' }, { key: 'number', label: 'Number' }, { key: 'openingBalance', label: 'Opening balance', align: 'right', format: 'money' }],
  fields: [{ key: 'name', label: 'Account name', required: true }, { key: 'bank', label: 'Bank', required: true }, { key: 'number', label: 'Account number' }, { key: 'openingBalance', label: 'Opening balance', type: 'money', min: 0 }],
});
