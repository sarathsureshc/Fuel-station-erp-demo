// Advances & loans: issue, track recoveries through payroll, outstanding balances.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh } from '../../core/router.js';
import { money, int } from '../../core/format.js';
import { today } from '../../core/time.js';
import { pageHeader, card, button, kpi } from '../../components/ui.js';
import { form } from '../../components/form.js';
import { openDrawer, toast } from '../../components/overlay.js';
import { filterBar } from '../../components/widgets.js';
import { activeEmployees } from '../../services/station.js';
import { issueAdvance, advanceBalance } from '../../services/hr/payroll.js';
import { advancesTable } from './profile-tabs.js';

export function openAdvanceForm(employeeId, onSaved) {
  const f = form({
    fields: [
      { key: 'employeeId', label: 'Employee', type: 'select', required: true, options: activeEmployees().map((e) => ({ value: e.id, label: e.name })) },
      { key: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'advance', label: 'Salary advance (recover next payroll)' }, { value: 'loan', label: 'Loan (monthly instalments)' }] },
      { key: 'amount', label: 'Amount', type: 'money', required: true, min: 1 },
      { key: 'instalment', label: 'Monthly instalment (loans)', type: 'money', min: 0 },
      { key: 'date', label: 'Date issued', type: 'date', required: true },
      { key: 'note', label: 'Purpose', span: 2 },
    ],
    values: { employeeId, type: 'advance', date: today() },
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    if (v.type === 'loan' && !(v.instalment > 0)) return toast('Enter a monthly instalment for the loan', 'danger');
    issueAdvance(v);
    toast(`${v.type === 'loan' ? 'Loan' : 'Advance'} of ${money(v.amount)} issued (paid from cash)`);
    d.close();
    onSaved?.();
  };
  const d = openDrawer({ title: 'Issue advance or loan', body: f.el, actions: [button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Issue', variant: 'primary', icon: 'check', onClick: save })] });
}

export function render(el) {
  const state = { q: '', status: 'open' };
  const host = h('div');
  const rows = () => db.all('advances').filter((a) => {
    const emp = db.get('employees', a.employeeId);
    if (state.q && !emp?.name.toLowerCase().includes(state.q.toLowerCase())) return false;
    if (state.status === 'open') return advanceBalance(a) > 0;
    if (state.status === 'settled') return advanceBalance(a) <= 0;
    return true;
  });
  const draw = () => host.replaceChildren(advancesTable(rows(), { showEmployee: true }));
  const all = db.all('advances');
  const open = all.filter((a) => advanceBalance(a) > 0);
  el.append(
    pageHeader({ title: 'Advances & Loans', crumbs: 'HR', desc: 'Salary advances are recovered in full in the next payroll; loans are recovered in monthly instalments.',
      actions: [can('payroll.prepare') && button({ label: 'Issue advance / loan', icon: 'plus', variant: 'primary', onClick: () => openAdvanceForm(null, refresh) })] }),
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Outstanding balance', value: money(open.reduce((a, x) => a + advanceBalance(x), 0)), icon: 'cash', tone: 'accent' }),
      kpi({ label: 'Open advances / loans', value: int(open.length), icon: 'file' }),
      kpi({ label: 'Issued (all time)', value: money(all.reduce((a, x) => a + x.amount, 0)), icon: 'wallet' }),
      kpi({ label: 'Recovered via payroll', value: money(all.reduce((a, x) => a + x.amount - advanceBalance(x), 0)), icon: 'checkCircle', tone: 'success' })),
    card({ title: 'Ledger', flush: true, body: [filterBar({
      search: 'Search employee…', values: state, onChange: (v) => { Object.assign(state, v); draw(); },
      filters: [{ key: 'status', label: 'Balances', options: [{ value: 'open', label: 'Open balance' }, { value: 'settled', label: 'Settled' }] }],
    }), host] }));
  draw();
}
