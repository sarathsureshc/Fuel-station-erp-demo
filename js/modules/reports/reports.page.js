// Reports shell: grouped report list, parameters, summary, chart, table, CSV export and print.
import { h } from '../../core/dom.js';
import { db } from '../../core/db.js';
import { navigate } from '../../core/router.js';
import { date, monthName } from '../../core/format.js';
import { pageHeader, card, kpi, button, emptyState } from '../../components/ui.js';
import { table } from '../../components/table.js';
import { printDoc } from '../../components/overlay.js';
import { docShell } from '../../components/widgets.js';
import { toCSV, download } from '../../core/csv.js';
import { today, addDays, monthOf, addMonths } from '../../core/time.js';

// Ops and HR report modules are optional so this page works while they are built.
async function loadReports() {
  const load = (path, name) => import(path).then((m) => m[name] || []).catch(() => []);
  const [ops, hr, fin] = await Promise.all([
    load('./ops-reports.js', 'OPS_REPORTS'), load('./hr-reports.js', 'HR_REPORTS'), load('./finance-reports.js', 'FINANCE_REPORTS'),
  ]);
  return [...ops, ...hr, ...fin];
}

function paramsFor(report, query) {
  const kinds = report.params || [];
  if (kinds.includes('date')) return { date: query.date || addDays(today(), -1) };
  if (kinds.includes('month')) return { month: query.month || addMonths(monthOf(today()), -1) };
  if (kinds.includes('dateRange')) return { from: query.from || addDays(today(), -6), to: query.to || today() };
  return {};
}

const periodLabel = (p) => (p.date ? date(p.date) : p.month ? monthName(p.month) : p.from ? `${date(p.from)} – ${date(p.to)}` : `As of ${date(today())}`);

function paramInputs(report, p) {
  const go = (patch) => {
    const q = new URLSearchParams({ r: report.key, ...p, ...patch });
    navigate(`/reports?${q}`);
  };
  const input = (type, key, label) => h('input', { class: 'input', type, value: p[key], 'aria-label': label, title: label, onChange: (e) => e.target.value && go({ [key]: e.target.value }) });
  if (p.date) return h('div', { class: 'report-params' }, input('date', 'date', 'Date'));
  if (p.month) return h('div', { class: 'report-params' }, input('month', 'month', 'Month'));
  if (p.from) {
    const quick = (days) => button({ label: `${days}d`, size: 'sm', variant: 'ghost', onClick: () => go({ from: addDays(today(), 1 - days), to: today() }) });
    return h('div', { class: 'report-params' }, input('date', 'from', 'From'), h('span', { class: 'muted' }, '→'), input('date', 'to', 'To'), quick(7), quick(30));
  }
  return null;
}

// Plain text of a cell, for CSV and print.
function cellText(c, r) {
  if (c.csv) return c.csv(r);
  const v = c.render ? c.render(r) : r[c.key];
  return v instanceof Node ? v.textContent : v ?? '';
}

function printReport(report, p, result) {
  const cols = result.columns;
  printDoc(docShell({ station: db.settings(),
    title: report.title, number: periodLabel(p),
    body: h('div', {},
      result.summary && h('p', result.summary.map((s) => `${s.label}: ${s.value}`).join(' ,  ')),
      h('table', h('thead', h('tr', cols.map((c) => h('th', { class: c.align === 'right' ? 'num' : '' }, c.label)))),
        h('tbody', result.rows.map((r) => h('tr', cols.map((c) => h('td', { class: c.align === 'right' ? 'num' : '' }, String(cellText(c, r))))))),
        cols.some((c) => c.total) && h('tfoot', h('tr', { class: 'total-row' }, cols.map((c, i) => h('td', { class: c.align === 'right' ? 'num' : '' }, c.total ? String(c.total(result.rows)) : i === 0 ? 'Total' : '')))))),
  }));
}

function reportList(reports, active) {
  const groups = {};
  reports.forEach((r) => (groups[r.group] ||= []).push(r));
  return card({
    flush: true,
    body: h('nav', { class: 'report-list', 'aria-label': 'Reports' }, Object.entries(groups).map(([g, items]) => [
      h('div', { class: 'grp' }, g),
      items.map((r) => h('button', { class: r.key === active ? 'active' : '', onClick: () => navigate(`/reports?r=${r.key}`) }, r.title)),
    ])),
  });
}

function reportView(report, query) {
  const p = paramsFor(report, query);
  let result;
  try { result = report.build(p); } catch (err) {
    return card({ title: report.title, body: emptyState({ icon: 'alert', title: 'Report failed', text: err.message }) });
  }
  const csv = () => download(`${report.key}-${p.from || p.date || p.month || today()}.csv`, toCSV(result.columns.map((c) => ({ label: c.label, csv: (r) => cellText(c, r) })), result.rows));
  return h('div', { class: 'stack' },
    card({
      title: report.title, sub: `${report.description || ''} Period: ${periodLabel(p)}.`,
      actions: [button({ label: 'CSV', icon: 'download', size: 'sm', onClick: csv }), button({ label: 'Print', icon: 'printer', size: 'sm', onClick: () => printReport(report, p, result) })],
      body: h('div', { class: 'stack' }, paramInputs(report, p),
        result.summary?.length ? h('div', { class: 'grid kpis' }, result.summary.map((s) => kpi({ label: s.label, value: s.value, icon: 'chart' }))) : h('p', { class: 'muted small' }, `${result.rows.length} rows`)),
    }),
    result.chart && card({ title: 'Overview', body: result.chart }),
    card({ flush: true, body: table({ columns: result.columns, rows: result.rows, pageSize: 50, sortKey: result.unsorted ? null : undefined }) }));
}

export async function render(el, _params, query) {
  const reports = await loadReports();
  const active = reports.find((r) => r.key === query.r) || reports[0];
  el.append(
    pageHeader({ title: 'Reports', desc: 'Operational, HR and financial reports with CSV export and print.' }),
    !reports.length ? emptyState({ icon: 'chart', title: 'No reports available' })
      : h('div', { class: 'report-layout' }, reportList(reports, active.key), reportView(active, query)),
  );
}
