// Station Setup: all master data via the resource engine, one tab per entity.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { pageHeader, badge } from '../../components/ui.js';
import { resourceView } from '../../components/resource.js';
import { urlTabs } from '../../components/page-tabs.js';
import { SUPPLIERS } from '../purchases/purchases.page.js';
import * as R from './setup-resources.js';

const TABS = [
  ['products', 'Products', R.PRODUCTS], ['tanks', 'Tanks', R.TANKS], ['dispensers', 'Dispensers', R.DISPENSERS], ['nozzles', 'Nozzles', R.NOZZLES],
  ['payments', 'Payment methods', R.PAYMENT_METHODS], ['suppliers', 'Suppliers', SUPPLIERS], ['expenses', 'Expense categories', R.EXPENSE_CATEGORIES],
  ['leave', 'Leave types', R.LEAVE_TYPES], ['holidays', 'Holidays', R.HOLIDAYS], ['incentives', 'Incentive rules', R.INCENTIVES], ['banks', 'Bank accounts', R.BANK_ACCOUNTS],
];

export function render(el, _params, query) {
  const tab = TABS.find((t) => t[0] === query.tab) || TABS[0];
  const counts = `${db.all('tanks').length} tanks · ${db.all('nozzles').length} nozzles · ${db.all('products').length} products`;
  el.append(
    pageHeader({ title: 'Station Setup', desc: `Master data that drives every module. ${counts}.`, actions: !can('setup.edit') && badge('View only', 'warning') }),
    urlTabs({ base: '/setup', active: tab[0], items: TABS.map(([key, label]) => ({ key, label })) }),
    h('div', {}, resourceView(tab[2])),
  );
}
