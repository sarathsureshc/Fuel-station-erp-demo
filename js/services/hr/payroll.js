// Payroll: build monthly lines from attendance, performance and advances; draft → approved → paid.
import { db } from '../../core/db.js';
import { monthDays, today } from '../../core/time.js';
import { round2, hourlyRate } from '../calc.js';
import { daySummary, hrSettings, PAID_WEIGHT } from './timesheet.js';
import { buildIndex, staffDay, incentivesFor } from './performance.js';

const sumAmt = (rows = []) => round2(rows.reduce((a, r) => a + (Number(r.amount) || 0), 0));

export const advanceBalance = (adv) => round2(adv.amount - (adv.recoveries || []).reduce((a, r) => a + r.amount, 0));

function dayWeight(s) {
  if (s.status === 'L') return db.get('leaveTypes', s.leave?.leaveTypeId)?.paid === false ? 0 : 1;
  return PAID_WEIGHT[s.status] ?? 0;
}

function attendance(emp, days) {
  const sums = days.map((d) => daySummary(emp.id, d));
  const count = (st) => sums.filter((s) => s.status === st).length;
  return {
    present: count('P') + count('LT'), late: count('LT'), half: count('H'), absent: count('A'), leave: count('L'),
    holidays: count('HOL'), weeklyOff: count('WO'), notEmployed: count('NA'),
    unpaidLeave: sums.filter((s) => s.status === 'L' && dayWeight(s) === 0).length,
    paidDays: round2(sums.reduce((a, s) => a + dayWeight(s), 0)),
    workedHours: round2(sums.reduce((a, s) => a + s.worked, 0)),
    otHours: round2(sums.reduce((a, s) => a + s.ot, 0)),
  };
}

function recoveriesFor(emp, monthEnd) {
  let advanceRecovery = 0;
  let loanInstalment = 0;
  const items = [];
  db.filter('advances', (a) => a.employeeId === emp.id && a.date <= monthEnd).forEach((a) => {
    const bal = advanceBalance(a);
    if (bal <= 0) return;
    const amt = round2(a.type === 'loan' ? Math.min(bal, a.instalment) : bal);
    if (a.type === 'loan') loanInstalment += amt; else advanceRecovery += amt;
    items.push({ advanceId: a.id, amount: amt });
  });
  return { advanceRecovery: round2(advanceRecovery), loanInstalment: round2(loanInstalment), recoveryItems: items };
}

function shortageDeduction(shortages, gross) {
  const { shortagePolicy, shortageCapPct } = hrSettings();
  if (shortagePolicy === 'none') return 0;
  if (shortagePolicy === 'capped') return round2(Math.min(shortages, (gross * shortageCapPct) / 100));
  return shortages;
}

export function buildLine(emp, month, idx, manual = {}) {
  const days = monthDays(month);
  const { workingDays, otMultiplier } = hrSettings();
  const att = attendance(emp, days);
  const allowancesFull = sumAmt(emp.allowances);
  const ratio = Math.min(1, att.paidDays / days.length);
  let basicEarned;
  let rateHour;
  if (emp.salaryType === 'monthly') { basicEarned = emp.basic * ratio; rateHour = hourlyRate(emp.basic + allowancesFull, workingDays, 8); }
  else if (emp.salaryType === 'daily') { basicEarned = emp.basic * Math.max(0, att.paidDays - att.weeklyOff); rateHour = round2(emp.basic / 8); }
  else { basicEarned = emp.basic * att.workedHours; rateHour = emp.basic; }
  const allowances = round2(allowancesFull * ratio);
  const overtimePay = round2(att.otHours * rateHour * (emp.otMultiplier || otMultiplier));
  const perf = days.map((d) => staffDay(emp.id, d, idx, false));
  const incentiveItems = incentivesFor(emp, perf).map((i) => ({ label: i.rule.name, amount: i.amount }));
  const shortages = round2(perf.reduce((a, d) => a + Math.max(0, -d.variance), 0));
  const rec = recoveriesFor(emp, days.at(-1));
  return finalize({
    employeeId: emp.id, salaryType: emp.salaryType, basic: emp.basic, ...att, lopDays: round2(days.length - att.paidDays),
    hourlyRate: rateHour, basicEarned: round2(basicEarned), allowances, overtimePay, incentives: sumAmt(incentiveItems), incentiveItems,
    shortages, ...rec, otherEarnings: manual.otherEarnings || [], otherDeductions: manual.otherDeductions || [],
    payMode: emp.payMode, paidAt: null, paidRef: '',
  });
}

export function finalize(line) {
  const gross = round2(line.basicEarned + line.allowances + line.overtimePay + line.incentives + sumAmt(line.otherEarnings));
  const shortageDeductionAmt = shortageDeduction(line.shortages, gross);
  const totalDeductions = round2(line.advanceRecovery + line.loanInstalment + shortageDeductionAmt + sumAmt(line.otherDeductions));
  return { ...line, gross, shortageDeduction: shortageDeductionAmt, totalDeductions, net: round2(gross - totalDeductions) };
}

const payableStaff = (month) => db.filter('employees', (e) => e.joinDate <= `${month}-31` && (!e.exitDate || e.exitDate >= `${month}-01`));

function buildLines(month, previous = []) {
  const days = monthDays(month);
  const idx = buildIndex(days[0], days.at(-1));
  return payableStaff(month).map((emp) => {
    const old = previous.find((l) => l.employeeId === emp.id);
    return buildLine(emp, month, idx, old || {});
  });
}

export const runTotals = (run) => ['gross', 'totalDeductions', 'net', 'overtimePay', 'incentives', 'basicEarned', 'allowances'].reduce((acc, k) => ({ ...acc, [k]: round2(run.lines.reduce((a, l) => a + l[k], 0)) }), {});

export function createRun(month) {
  if (db.find('payrollRuns', (r) => r.month === month)) throw new Error('A payroll run already exists for this month');
  if (month >= today().slice(0, 7)) throw new Error('Payroll can only be run for a completed month');
  return db.insert('payrollRuns', { month, status: 'draft', workingDays: hrSettings().workingDays, lines: buildLines(month), approvedBy: null, approvedAt: null, paidAt: null });
}

export function recalcRun(runId) {
  const run = db.get('payrollRuns', runId);
  if (run.status !== 'draft') throw new Error('Only draft runs can be recalculated');
  return db.update('payrollRuns', runId, { lines: buildLines(run.month, run.lines) });
}

export function setAdjustments(runId, employeeId, { otherEarnings, otherDeductions }) {
  const run = db.get('payrollRuns', runId);
  if (run.status !== 'draft') throw new Error('Run is locked');
  const lines = run.lines.map((l) => (l.employeeId === employeeId ? finalize({ ...l, otherEarnings, otherDeductions }) : l));
  return db.update('payrollRuns', runId, { lines });
}

export function approveRun(runId) {
  const run = db.get('payrollRuns', runId);
  if (run.status !== 'draft') throw new Error('Run is not a draft');
  return db.update('payrollRuns', runId, { status: 'approved', approvedBy: db.meta().session, approvedAt: new Date().toISOString() }, 'approve');
}

export function payRun(runId, paidAt = new Date().toISOString()) {
  const run = db.get('payrollRuns', runId);
  if (run.status !== 'approved') throw new Error('Approve the run before paying');
  const lines = run.lines.map((l) => ({ ...l, paidAt, paidRef: l.payMode === 'bank' ? `SAL-${run.month.replace('-', '')}-${db.get('employees', l.employeeId)?.code.slice(-3)}` : 'Cash' }));
  lines.forEach((l) => l.recoveryItems.forEach((it) => {
    const adv = db.get('advances', it.advanceId);
    if (adv) db.update('advances', adv.id, { recoveries: [...(adv.recoveries || []), { payrollRunId: run.id, month: run.month, amount: it.amount }] });
  }));
  return db.update('payrollRuns', runId, { lines, status: 'paid', paidAt });
}

export function issueAdvance({ employeeId, date, type, amount, instalment, note }) {
  if (!(amount > 0)) throw new Error('Amount must be greater than zero');
  return db.insert('advances', { employeeId, date, type, amount, instalment: type === 'loan' ? instalment || amount : amount, note: note || '', recoveries: [] });
}

export const payslipsOf = (employeeId) => db.filter('payrollRuns', (r) => r.status !== 'draft')
  .map((run) => ({ run, line: run.lines.find((l) => l.employeeId === employeeId) })).filter((x) => x.line)
  .sort((a, b) => b.run.month.localeCompare(a.run.month));
