// Demo authentication: current user, roles and permission checks.
import { db } from './db.js';

const VIEW = ['dashboard.view', 'setup.view', 'shifts.view', 'tanks.view', 'sales.view', 'purchases.view',
  'inventory.view', 'customers.view', 'hr.view', 'roster.view', 'attendance.view', 'leave.view',
  'performance.view', 'payroll.view', 'expenses.view', 'accounts.view', 'reports.view', 'myhr.view'];

const ROLES = {
  admin: ['*'],
  manager: [...VIEW, 'setup.edit', 'pricing.edit', 'shifts.manage', 'shifts.approve', 'pos.use', 'pos.void',
    'pos.override', 'tanks.dip', 'tanks.receive', 'purchases.edit', 'inventory.edit', 'customers.edit', 'hr.edit',
    'roster.edit', 'attendance.edit', 'leave.approve', 'payroll.prepare', 'expenses.edit', 'accounts.edit', 'dayclose.do'],
  cashier: ['dashboard.view', 'shifts.view', 'shifts.manage', 'pos.use', 'sales.view', 'tanks.view', 'tanks.dip',
    'customers.view', 'inventory.view', 'roster.view', 'myhr.view'],
  accountant: [...VIEW, 'purchases.edit', 'customers.edit', 'payroll.prepare', 'payroll.approve', 'payroll.pay',
    'expenses.edit', 'accounts.edit', 'dayclose.do'],
  staff: ['myhr.view'],
};

export const ROLE_LABELS = { admin: 'Owner / Admin', manager: 'Manager', cashier: 'Cashier', accountant: 'Accountant', staff: 'Staff' };

export function currentUser() {
  const id = db.meta().session;
  return id ? db.get('users', id) : null;
}

export function login(userId, pin) {
  const user = db.get('users', userId);
  if (!user || user.pin !== pin) return false;
  db.setMeta({ session: user.id });
  return true;
}

export const logout = () => db.setMeta({ session: null });
export const switchUser = (userId) => db.setMeta({ session: userId });

export function can(perm, user = currentUser()) {
  if (!user) return false;
  const perms = ROLES[user.role] || [];
  return perms.includes('*') || perms.includes(perm);
}

export const homeFor = (user) => (user?.role === 'staff' ? '/my-hr' : '/dashboard');

db.setActor(() => currentUser()?.id || null);
