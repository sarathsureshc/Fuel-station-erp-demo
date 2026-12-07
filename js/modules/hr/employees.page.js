// Employees: directory with today's attendance status, filters and the employee form.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { can } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { money, int } from '../../core/format.js';
import { today } from '../../core/time.js';
import { pageHeader, card, button, kpi, statusBadge } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { filterBar } from '../../components/widgets.js';
import { defineResource, openResourceForm } from '../../components/resource.js';
import { toCSV, download } from '../../core/csv.js';
import { daySummary } from '../../services/hr/timesheet.js';
import { empCell, dayChip } from './hr-ui.js';

const DESIGNATIONS = ['Attendant', 'Cashier', 'Supervisor', 'Manager', 'Helper', 'Security', 'Accountant'];
const allowance = (emp, name) => emp.allowances?.find((a) => a.name === name)?.amount || 0;

export const employeeResource = defineResource({
  collection: 'employees', title: 'Employees', singular: 'employee', wide: true,
  defaults: { status: 'active', employmentType: 'permanent', salaryType: 'monthly', payMode: 'bank', department: 'Forecourt', designation: 'Attendant', joinDate: today(), otMultiplier: 1.5 },
  fields: [
    { section: 'Personal' },
    { key: 'name', label: 'Full name', required: true },
    { key: 'phone', label: 'Phone' },
    { key: 'dob', label: 'Date of birth', type: 'date' },
    { key: 'nationalId', label: 'National ID' },
    { key: 'address', label: 'Address', span: 2 },
    { section: 'Job' },
    { key: 'code', label: 'Employee code', required: true },
    { key: 'designation', label: 'Designation', type: 'select', required: true, options: DESIGNATIONS },
    { key: 'department', label: 'Department', type: 'select', required: true, options: ['Forecourt', 'Shop', 'Office'] },
    { key: 'employmentType', label: 'Employment type', type: 'select', required: true, options: ['permanent', 'contract', 'part-time'] },
    { key: 'joinDate', label: 'Join date', type: 'date', required: true },
    { key: 'status', label: 'Status', type: 'select', required: true, options: ['active', 'on-leave', 'resigned'] },
    { section: 'Pay' },
    { key: 'salaryType', label: 'Salary type', type: 'select', required: true, options: [{ value: 'monthly', label: 'Monthly' }, { value: 'daily', label: 'Daily wage' }, { value: 'hourly', label: 'Hourly' }] },
    { key: 'basic', label: 'Basic (monthly amount or daily/hourly rate)', type: 'money', required: true, min: 0 },
    { key: 'housing', label: 'Housing allowance', type: 'money', min: 0 },
    { key: 'transport', label: 'Transport allowance', type: 'money', min: 0 },
    { key: 'otMultiplier', label: 'Overtime multiplier', type: 'number', min: 1, max: 3, step: 0.25 },
    { key: 'payMode', label: 'Payment mode', type: 'select', required: true, options: [{ value: 'bank', label: 'Bank transfer' }, { value: 'cash', label: 'Cash' }] },
    { key: 'pin', label: 'Time-clock PIN (4 digits)', required: true, maxlength: 4, validate: (v) => (/^\d{4}$/.test(v) ? '' : 'Enter 4 digits') },
  ],
  beforeSave: ({ housing, transport, ...v }) => ({
    ...v, allowances: [{ name: 'Housing', amount: housing || 0 }, { name: 'Transport', amount: transport || 0 }].filter((a) => a.amount),
  }),
});

export const editEmployee = (emp, onSaved) => openResourceForm(employeeResource,
  emp ? { ...emp, housing: allowance(emp, 'Housing'), transport: allowance(emp, 'Transport') } : null, onSaved);

const monthlyCost = (e) => (e.salaryType === 'monthly' ? e.basic : e.basic * (e.salaryType === 'daily' ? 26 : 208)) + (e.allowances || []).reduce((a, x) => a + x.amount, 0);

export function render(el) {
  const state = { q: '', department: '', designation: '', status: '' };
  const host = h('div');
  const t = today();
  const all = () => db.all('employees');
  const rows = () => all().filter((e) => (!state.q || `${e.name} ${e.code} ${e.phone}`.toLowerCase().includes(state.q.toLowerCase()))
    && ['department', 'designation', 'status'].every((k) => !state[k] || e[k] === state[k]));
  const columns = [
    { key: 'name', label: 'Employee', render: (e) => empCell(e) },
    { key: 'department', label: 'Department' },
    { key: 'employmentType', label: 'Type' },
    { key: 'salaryType', label: 'Pay', render: (e) => `${money(e.basic)} / ${e.salaryType === 'monthly' ? 'month' : e.salaryType === 'daily' ? 'day' : 'hour'}` },
    { key: 'phone', label: 'Phone' },
    { key: 'today', label: 'Today', sortable: false, render: (e) => dayChip(daySummary(e.id, t)) },
    { key: 'status', label: 'Status', render: (e) => statusBadge(e.status) },
  ];
  const draw = () => host.replaceChildren(table({ columns, rows: rows(), sortKey: 'name', sortDir: 'asc', onRowClick: (e) => navigate(`/hr/employees/${e.id}`) }));
  const active = all().filter((e) => e.status !== 'resigned');
  const todays = active.map((e) => daySummary(e.id, t));
  const exportCsv = () => download('employees.csv', toCSV(columns.filter((c) => c.key !== 'today').map((c) => ({ label: c.label, csv: (e) => (c.key === 'name' ? e.name : c.key === 'salaryType' ? `${e.basic}/${e.salaryType}` : e[c.key]) })), rows()));

  el.append(
    pageHeader({
      title: 'Employees', crumbs: 'HR', desc: 'Staff directory, job and pay details. Click a person to open their full profile.',
      actions: [button({ label: 'Export', icon: 'download', onClick: exportCsv }), can('hr.edit') && button({ label: 'New employee', icon: 'plus', variant: 'primary', onClick: () => editEmployee(null, () => navigate('/hr/employees')) })],
    }),
    h('div', { class: 'grid kpis' },
      kpi({ label: 'Active staff', value: int(active.length), icon: 'users' }),
      kpi({ label: 'On duty now', value: int(todays.filter((s) => s.open).length), icon: 'clock', tone: 'success' }),
      kpi({ label: 'On leave today', value: int(todays.filter((s) => s.status === 'L').length), icon: 'plane', tone: 'info' }),
      kpi({ label: 'Monthly payroll cost (est.)', value: money(active.reduce((a, e) => a + monthlyCost(e), 0), { compact: true }), icon: 'wallet', tone: 'accent' })),
    card({
      title: 'Staff directory', flush: true,
      body: [filterBar({
        search: 'Search name, code or phone…', values: state, onChange: (v) => { Object.assign(state, v); draw(); },
        filters: [
          { key: 'department', label: 'Departments', options: ['Forecourt', 'Shop', 'Office'] },
          { key: 'designation', label: 'Designations', options: DESIGNATIONS },
          { key: 'status', label: 'Statuses', options: ['active', 'on-leave', 'resigned'] },
        ],
      }), host],
    }));
  draw();
}
