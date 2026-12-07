// Settings: station profile, operations, shift templates, HR rules, users & roles, data backup / reset.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { ROLE_LABELS } from '../../core/auth.js';
import { refresh } from '../../core/router.js';
import { pct, dateTime } from '../../core/format.js';
import { pageHeader, card, button, badge, progress, statList } from '../../components/ui.js';
import { form } from '../../components/form.js';
import { confirm, toast } from '../../components/overlay.js';
import { defineResource, resourceView } from '../shared/resource.js';
import { urlTabs } from '../../components/page-tabs.js';
import { download } from '../../core/csv.js';
import { applyTheme } from '../../theme.js';
import { cashTolerance } from '../../services/shift.js';
import { seedDemo } from '../../seed/seed.js';

const QUOTA = 5 * 1024 * 1024;

function settingsForm(title, sub, fields, values, toPatch) {
  const f = form({ fields, values });
  const save = () => {
    const v = f.validate();
    if (!v) return;
    db.saveSettings(toPatch(v));
    applyTheme();
    toast(`${title} saved`);
    refresh();
  };
  return card({ title, sub, body: h('div', { class: 'stack' }, f.el, h('div', { class: 'row justify-end' }, button({ label: 'Save changes', icon: 'check', variant: 'primary', onClick: save }))) });
}

function generalTab(s) {
  return h('div', { class: 'stack' },
    settingsForm('Station profile', 'Shown on receipts, invoices, payslips and reports', [
      { key: 'stationName', label: 'Station name', required: true, span: 2 },
      { key: 'address', label: 'Address', span: 2 },
      { key: 'phone', label: 'Phone' },
      { key: 'taxId', label: 'Tax ID' },
    ], s, (v) => v),
    settingsForm('Operations', 'Units, controls and alert thresholds', [
      { key: 'currency', label: 'Currency symbol', required: true, maxlength: 4 },
      { key: 'volumeUnit', label: 'Volume unit', type: 'select', required: true, options: [{ value: 'L', label: 'Litres (L)' }, { value: 'gal', label: 'Gallons (gal)' }] },
      { key: 'varianceTolerancePct', label: 'Wet-stock variance tolerance %', type: 'number', min: 0, max: 5, step: 0.05, required: true },
      { key: 'cashTolerance', label: 'Cash variance tolerance', type: 'money', min: 0, required: true, hint: 'Shift cash differences up to this amount show as a plain figure; larger ones are flagged Short or Excess.' },
      { key: 'lowTankPct', label: 'Default low-tank alert %', type: 'number', min: 1, max: 90, required: true },
      { key: 'creditMode', label: 'Over credit limit', type: 'select', required: true, options: [{ value: 'block', label: 'Block the sale (manager override)' }, { value: 'warn', label: 'Warn only' }] },
      { key: 'openingCash', label: 'Opening cash balance', type: 'money', min: 0 },
      { key: 'theme', label: 'Theme', type: 'select', required: true, options: [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Follow system' }] },
    ], { ...s, cashTolerance: cashTolerance() }, (v) => v));
}

function shiftsTab(s) {
  const rows = (s.shiftTemplates || []).map((t) => ({ ...t }));
  const body = h('tbody');
  const input = (row, key, type) => h('input', { class: 'input', type, value: row[key], 'aria-label': key, onInput: (e) => { row[key] = type === 'number' ? Number(e.target.value) : e.target.value; } });
  const draw = () => body.replaceChildren(...rows.map((r, i) => h('tr',
    h('td', input(r, 'name', 'text')), h('td', input(r, 'start', 'time')), h('td', input(r, 'end', 'time')), h('td', input(r, 'breakMinutes', 'number')),
    h('td', button({ icon: 'trash', variant: 'ghost', size: 'sm', title: 'Remove', onClick: () => { rows.splice(i, 1); draw(); } })))));
  draw();
  const save = () => {
    if (rows.some((r) => !r.name || !r.start || !r.end)) return toast('Every shift needs a name, start and end', 'danger');
    db.saveSettings({ shiftTemplates: rows });
    toast('Shift templates saved');
  };
  return card({
    title: 'Shift templates', sub: 'Used by shift opening, the roster and timesheets. A shift ending before it starts runs past midnight.',
    body: h('div', { class: 'stack' },
      h('table', { class: 'line-editor' }, h('thead', h('tr', ['Name', 'Start', 'End', 'Break (min)', ''].map((t) => h('th', t)))), body),
      h('div', { class: 'row between' }, button({ label: 'Add shift', icon: 'plus', size: 'sm', onClick: () => { rows.push({ name: '', start: '08:00', end: '16:00', breakMinutes: 30 }); draw(); } }),
        button({ label: 'Save templates', icon: 'check', variant: 'primary', onClick: save }))),
  });
}

function hrTab(s) {
  return settingsForm('HR & payroll rules', 'Applied to timesheets, overtime and payroll runs', [
    { key: 'graceMin', label: 'Late grace (minutes)', type: 'number', min: 0, max: 60, required: true },
    { key: 'otMultiplier', label: 'Overtime multiplier', type: 'number', min: 1, max: 3, step: 0.25, required: true },
    { key: 'maxWeeklyHours', label: 'Max weekly hours', type: 'number', min: 20, max: 80, required: true },
    { key: 'minRestHours', label: 'Min rest between shifts (h)', type: 'number', min: 0, max: 24, required: true },
    { key: 'workingDays', label: 'Working days per month', type: 'number', min: 20, max: 31, required: true },
    { key: 'payrollDay', label: 'Payroll due by day', type: 'number', min: 1, max: 28, required: true },
    { key: 'shortagePolicy', label: 'Cash shortage deduction', type: 'select', required: true, options: [{ value: 'full', label: 'Deduct in full' }, { value: 'capped', label: 'Deduct up to a cap' }, { value: 'none', label: 'Do not deduct' }] },
    { key: 'shortageCapPct', label: 'Shortage cap (% of gross)', type: 'number', min: 0, max: 100 },
  ], { graceMin: 10, otMultiplier: 1.5, maxWeeklyHours: 48, minRestHours: 8, workingDays: 26, payrollDay: 5, shortagePolicy: 'capped', shortageCapPct: 10, ...s.hr }, (v) => ({ hr: { ...s.hr, ...v } }));
}

const USERS = defineResource({
  title: 'Users & roles', singular: 'user', collection: 'users', icon: 'users', permissions: { edit: 'settings.edit' }, search: ['name'],
  description: 'Demo sign-in uses a 4-digit PIN. Roles control menus and actions.', defaults: { role: 'cashier', active: true },
  columns: [
    { key: 'name', label: 'User', render: (r) => h('div', {}, h('div', { class: 'strong' }, r.name), h('div', { class: 'xs muted' }, r.title || '')) },
    { key: 'role', label: 'Role', render: (r) => badge(ROLE_LABELS[r.role], r.role === 'admin' ? 'accent' : 'primary') },
    { key: 'employeeId', label: 'Employee', ref: 'employees' },
    { key: 'pin', label: 'PIN', render: () => '••••' },
    { key: 'active', label: 'Status', render: (r) => (r.active === false ? badge('Disabled') : badge('Active', 'success')) },
  ],
  fields: [
    { key: 'name', label: 'Name', required: true },
    { key: 'title', label: 'Job title' },
    { key: 'role', label: 'Role', type: 'select', required: true, options: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })) },
    { key: 'pin', label: 'PIN (4 digits)', required: true, maxlength: 4, validate: (v) => (/^\d{4}$/.test(v) ? '' : 'Enter exactly 4 digits') },
    { key: 'employeeId', label: 'Linked employee', type: 'select', ref: 'employees', hint: 'Needed for My HR self-service' },
    { key: 'active', label: 'Status', type: 'checkbox', checkLabel: 'Can sign in' },
  ],
});

function dataTab() {
  const used = db.sizeBytes();
  const usedPct = (used / QUOTA) * 100;
  const exportBackup = () => {
    download(`fueldesk-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(db.exportAll()), 'application/json');
    toast('Backup downloaded');
  };
  const fileInput = h('input', { type: 'file', accept: 'application/json', class: 'hidden', onChange: (e) => importBackup(e.target.files[0]) });
  const importBackup = async (file) => {
    if (!file) return;
    if (!(await confirm({ title: 'Restore backup?', message: `All current data will be replaced with ${file.name}.`, okLabel: 'Restore', danger: true }))) return;
    try {
      db.importAll(JSON.parse(await file.text()));
      location.reload();
    } catch (err) { toast(err.message, 'danger'); }
  };
  const reset = async () => {
    if (!(await confirm({ title: 'Reset demo data?', message: 'All changes are discarded and a fresh 30-day demo history is generated.', okLabel: 'Reset demo', danger: true }))) return;
    await seedDemo();
    location.hash = '#/login';
    location.reload();
  };
  return h('div', { class: 'grid c2' },
    card({
      title: 'Backup & restore', sub: 'Data lives only in this browser. Export it to keep or move it.',
      body: h('div', { class: 'stack' },
        h('div', { class: 'row wrap' }, button({ label: 'Export backup (JSON)', icon: 'download', variant: 'primary', onClick: exportBackup }), button({ label: 'Import backup', icon: 'upload', onClick: () => fileInput.click() }), fileInput),
        h('div', { class: 'demo-banner' }, h('div', { class: 'grow' }, h('div', { class: 'strong' }, 'Reset demo data'), h('div', { class: 'small muted' }, 'Restore the original Harbor Point story: 30 days of shifts, deliveries, HR and payroll.')), button({ label: 'Reset', icon: 'refresh', variant: 'danger', onClick: reset }))),
    }),
    card({
      title: 'Browser storage', sub: 'localStorage usage for this demo',
      body: h('div', { class: 'storage-meter' },
        h('div', { class: 'row between' }, h('span', { class: 'strong' }, `${(used / 1024 / 1024).toFixed(2)} MB used`), h('span', { class: 'muted small' }, `of ~5 MB, ${pct(usedPct, 0)}`)),
        progress(usedPct, usedPct > 80 ? 'var(--danger)' : 'var(--primary)'),
        statList([{ label: 'Collections', value: db.collections().length }, { label: 'Sales records', value: db.all('sales').length.toLocaleString() }, { label: 'Demo seeded', value: dateTime(db.meta().seededAt) }])),
    }));
}

export function render(el, _params, query) {
  const tab = query.tab || 'general';
  const s = db.settings();
  const views = { general: () => generalTab(s), shifts: () => shiftsTab(s), hr: () => hrTab(s), users: () => resourceView(USERS), data: dataTab };
  el.append(
    pageHeader({ title: 'Settings', desc: 'Configure the station, controls, HR rules, users and data.' }),
    urlTabs({ base: '/settings', active: tab, items: [{ key: 'general', label: 'General' }, { key: 'shifts', label: 'Shift templates' }, { key: 'hr', label: 'HR & payroll' }, { key: 'users', label: 'Users & roles' }, { key: 'data', label: 'Data' }] }),
    (views[tab] || views.general)(),
  );
}
