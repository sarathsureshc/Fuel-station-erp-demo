// Seeds last month's payroll run as paid so payslips and recoveries exist on first load.
import { db } from '../core/db.js';
import { createRun, approveRun, payRun } from '../services/hr/payroll.js';
import { addMonths, today } from '../core/time.js';

export async function seedPayroll(month, people) {
  const accountant = people.users.find((u) => u.role === 'accountant');
  const session = db.meta().session;
  db.setMeta({ session: accountant.id });
  const run = createRun(month);
  approveRun(run.id);
  const payDay = `${addMonths(month, 1)}-01`;
  const paidOn = payDay <= today() ? payDay : today();
  payRun(run.id, `${paidOn}T10:00:00.000Z`);
  db.update('payrollRuns', run.id, { approvedAt: `${paidOn}T08:30:00.000Z` });
  db.setMeta({ session });
}
