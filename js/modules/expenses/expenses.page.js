// Expenses: monthly KPIs, category breakdown, expense list, new expense and recurring one-click posting.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { refresh } from '../../core/router.js';
import { money, date, monthName } from '../../core/format.js';
import { pageHeader, kpi, card, button, badge, emptyState } from '../../components/ui.js';
import { table, sum } from '../../components/table.js';
import { form } from '../../components/form.js';
import { filterBar } from '../../components/widgets.js';
import { openDrawer, toast, confirm } from '../../components/overlay.js';
import { donutChart, barChart } from '../../components/chart.js';
import { round2, sumBy, groupBy } from '../../services/calc.js';
import { isLocked } from '../../services/day-close.js';
import { today, monthOf, addMonths, monthDays } from '../../core/time.js';
import { shortDate } from '../../core/format.js';

const COLORS = ['var(--primary)', 'var(--accent)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--fuel-unleaded)', 'var(--fuel-premium)', 'var(--text-muted)'];
const catName = (id) => db.get('expenseCategories', id)?.name || '—';
const PAID_FROM = [{ value: 'cash', label: 'Cash' }, { value: 'till', label: 'Shift till' }, { value: 'bank', label: 'Bank' }];

function openExpense(record, preset = {}) {
  const f = form({
    values: record || { date: today(), paidFrom: 'cash', ...preset },
    fields: [
      { key: 'date', label: 'Date', type: 'date', required: true, validate: (v) => (isLocked(v) ? 'This day is closed' : '') },
      { key: 'categoryId', label: 'Category', type: 'select', ref: 'expenseCategories', required: true },
      { key: 'amount', label: 'Amount', type: 'money', min: 0.01, required: true },
      { key: 'paidFrom', label: 'Paid from', type: 'select', required: true, options: PAID_FROM },
      { key: 'note', label: 'Description', span: 2, placeholder: 'What was this for?' },
      { key: 'attachment', label: 'Receipt / invoice no.', span: 2, placeholder: 'Optional reference' },
    ],
  });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    if (record) db.update('expenses', record.id, v); else db.insert('expenses', v);
    toast(record ? 'Expense updated' : `Expense of ${money(v.amount)} recorded`);
    d.close();
    refresh();
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Delete expense?', message: 'This cannot be undone.', okLabel: 'Delete', danger: true }))) return;
    db.remove('expenses', record.id);
    d.close();
    refresh();
  };
  const locked = record && isLocked(record.date);
  const d = openDrawer({
    title: record ? 'Edit expense' : 'New expense', sub: locked ? 'Day is closed — read only' : '',
    body: f.el,
    actions: locked ? [button({ label: 'Close', onClick: () => d.close() })] : [
      record && h('span', { class: 'grow' }, button({ label: 'Delete', icon: 'trash', variant: 'ghost', onClick: remove })),
      button({ label: 'Cancel', onClick: () => d.close() }), button({ label: 'Save', variant: 'primary', icon: 'check', onClick: save }),
    ].filter(Boolean),
  });
}

function recurringCard(month) {
  const cats = db.filter('expenseCategories', (c) => c.recurring);
  const posted = (c) => db.find('expenses', (e) => e.categoryId === c.id && monthOf(e.date) === month);
  const post = (c) => {
    db.insert('expenses', { date: today(), categoryId: c.id, amount: c.defaultAmount, paidFrom: 'bank', note: `${c.name} · ${monthName(month)} (recurring)` });
    toast(`${c.name} posted for ${monthName(month)}`);
    refresh();
  };
  return card({
    title: 'Recurring expenses', sub: monthName(month),
    body: cats.length ? h('div', { class: 'stack tight' }, cats.map((c) => {
      const done = posted(c);
      return h('div', { class: 'row between', style: { padding: '6px 0' } },
        h('div', {}, h('div', { class: 'strong' }, c.name), h('div', { class: 'xs muted' }, money(c.defaultAmount))),
        done ? badge(`Posted ${date(done.date)}`, 'success') : can('expenses.edit') ? button({ label: 'Post now', size: 'sm', icon: 'check', onClick: () => post(c) }) : badge('Due', 'warning'));
    })) : emptyState({ icon: 'calendar', title: 'No recurring categories', text: 'Mark a category as recurring in Station Setup.' }),
  });
}

function listCard() {
  const state = { q: '', categoryId: '', paidFrom: '' };
  const host = h('div');
  const draw = () => host.replaceChildren(table({
    rows: db.all('expenses').filter((e) => (!state.categoryId || e.categoryId === state.categoryId) && (!state.paidFrom || e.paidFrom === state.paidFrom)
      && (!state.q || (e.note || '').toLowerCase().includes(state.q.toLowerCase()))).map((e) => ({ ...e, category: catName(e.categoryId) })),
    sortKey: 'date', onRowClick: can('expenses.edit') ? (r) => openExpense(r) : null,
    columns: [
      { key: 'date', label: 'Date', render: (r) => date(r.date) },
      { key: 'category', label: 'Category', render: (r) => h('span', { class: 'strong' }, r.category) },
      { key: 'note', label: 'Description' },
      { key: 'paidFrom', label: 'Paid from', render: (r) => badge(r.paidFrom, r.paidFrom === 'bank' ? 'primary' : 'accent') },
      { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount), total: (all) => money(sum(all, (r) => r.amount)) },
    ],
  }));
  draw();
  return card({
    title: 'All expenses', flush: true,
    body: [filterBar({
      search: 'Search descriptions…',
      filters: [{ key: 'categoryId', label: 'Categories', ref: 'expenseCategories' }, { key: 'paidFrom', label: 'Payment sources', options: PAID_FROM }],
      onChange: (v) => { Object.assign(state, v); draw(); },
    }), host],
  });
}

export function render(el) {
  const month = monthOf(today());
  const thisMonth = db.filter('expenses', (e) => monthOf(e.date) === month);
  const lastMonth = db.filter('expenses', (e) => monthOf(e.date) === addMonths(month, -1));
  const last30 = db.filter('expenses', (e) => e.date >= monthDays(addMonths(month, -1))[0]);
  const byCat = Object.entries(groupBy(last30, (e) => catName(e.categoryId))).map(([label, rows], i) => ({ label, value: sumBy(rows, (r) => r.amount), color: COLORS[i % COLORS.length] })).sort((a, b) => b.value - a.value);
  const days = monthDays(addMonths(month, -1)).concat(monthDays(month)).filter((d) => d <= today()).slice(-30);
  const daily = days.map((d) => sumBy(db.filter('expenses', (e) => e.date === d), (e) => e.amount));
  el.append(
    pageHeader({ title: 'Expenses', desc: 'Operating costs paid from cash, the shift till or the bank.', actions: can('expenses.edit') && button({ label: 'New expense', icon: 'plus', variant: 'primary', onClick: () => openExpense(null) }) }),
    h('div', { class: 'grid kpis' },
      kpi({ label: `${monthName(month)} to date`, value: money(sumBy(thisMonth, (e) => e.amount)), icon: 'file', hint: `${thisMonth.length} entries` }),
      kpi({ label: monthName(addMonths(month, -1)), value: money(sumBy(lastMonth, (e) => e.amount)), icon: 'calendar', tone: 'info' }),
      kpi({ label: 'Paid in cash (this month)', value: money(sumBy(thisMonth.filter((e) => e.paidFrom !== 'bank'), (e) => e.amount)), icon: 'cash', tone: 'accent' }),
      kpi({ label: 'Largest category', value: byCat[0]?.label || '—', icon: 'chart', tone: 'success', hint: byCat[0] ? money(round2(byCat[0].value)) : '' })),
    h('div', { class: 'grid c2-1' },
      card({ title: 'Daily spend', sub: 'Last 30 days', body: barChart({ labels: days.map(shortDate), series: [{ name: 'Expenses', color: 'var(--primary)', values: daily }], fmt: (v) => money(v, { compact: true }), height: 220 }) }),
      card({ title: 'By category', sub: 'Since last month', body: donutChart({ items: byCat, size: 150, fmt: (v) => money(v, { compact: true }) }) })),
    h('div', { class: 'grid c2-1' }, listCard(), recurringCard(month)),
  );
}
