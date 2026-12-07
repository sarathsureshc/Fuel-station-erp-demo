// Route table: path → lazy page module, nav placement, icon and permission.
const page = (path) => () => import(`./modules/${path}.page.js`);

export const ROUTES = [
  { path: '/login', load: page('auth/login'), bare: true, public: true },
  { path: '/time-clock', load: page('hr/time-clock'), bare: true, public: true },

  { path: '/dashboard', title: 'Dashboard', icon: 'dashboard', group: 'Today', nav: true, perm: 'dashboard.view', load: page('dashboard/dashboard') },
  { path: '/pos', title: 'Point of sale', icon: 'pos', group: 'Today', nav: true, perm: 'pos.use', load: page('pos/pos') },
  { path: '/shifts', title: 'Shifts', icon: 'clock', group: 'Today', nav: true, perm: 'shifts.view', load: page('shifts/shifts') },
  { path: '/shifts/:id', title: 'Shift', perm: 'shifts.view', parent: '/shifts', load: page('shifts/shift-detail') },
  { path: '/shifts/:id/close', title: 'Close shift', perm: 'shifts.manage', parent: '/shifts', load: page('shifts/shift-close') },
  { path: '/tanks', title: 'Tanks & wet stock', icon: 'cylinder', group: 'Forecourt', nav: true, perm: 'tanks.view', load: page('tanks/tanks') },
  { path: '/tanks/:id', title: 'Tank', perm: 'tanks.view', parent: '/tanks', load: page('tanks/tank-detail') },
  { path: '/pricing', title: 'Fuel pricing', icon: 'tag', group: 'Forecourt', nav: true, perm: 'setup.view', load: page('pricing/pricing') },

  { path: '/sales', title: 'Sales', icon: 'receipt', group: 'Sales & stock', nav: true, perm: 'sales.view', load: page('sales/sales') },
  { path: '/customers', title: 'Customers & credit', icon: 'idcard', group: 'Sales & stock', nav: true, perm: 'customers.view', load: page('customers/customers') },
  { path: '/customers/:id', title: 'Customer', perm: 'customers.view', parent: '/customers', load: page('customers/customer-detail') },
  { path: '/purchases', title: 'Purchases', icon: 'truck', group: 'Sales & stock', nav: true, perm: 'purchases.view', load: page('purchases/purchases') },
  { path: '/inventory', title: 'Shop inventory', icon: 'box', group: 'Sales & stock', nav: true, perm: 'inventory.view', load: page('inventory/inventory') },

  { path: '/hr/employees', title: 'Employees', icon: 'users', group: 'People', nav: true, perm: 'hr.view', load: page('hr/employees') },
  { path: '/hr/employees/:id', title: 'Employee', perm: 'hr.view', parent: '/hr/employees', load: page('hr/employee-profile') },
  { path: '/hr/roster', title: 'Roster', icon: 'calendar', group: 'People', nav: true, perm: 'roster.view', load: page('hr/roster') },
  { path: '/hr/attendance', title: 'Attendance', icon: 'checkCircle', group: 'People', nav: true, perm: 'attendance.view', load: page('hr/attendance') },
  { path: '/hr/leave', title: 'Leave', icon: 'plane', group: 'People', nav: true, perm: 'leave.view', load: page('hr/leave') },
  { path: '/hr/performance', title: 'Staff sales', icon: 'award', group: 'People', nav: true, perm: 'performance.view', load: page('hr/performance') },
  { path: '/hr/payroll', title: 'Payroll', icon: 'wallet', group: 'People', nav: true, perm: 'payroll.view', load: page('hr/payroll') },
  { path: '/hr/payroll/:id', title: 'Payroll run', perm: 'payroll.view', parent: '/hr/payroll', load: page('hr/payroll-run') },
  { path: '/hr/advances', title: 'Advances & loans', icon: 'cash', group: 'People', nav: true, perm: 'payroll.view', load: page('hr/advances') },
  { path: '/my-hr', title: 'My HR', icon: 'user', group: 'Me', nav: true, perm: 'myhr.view', load: page('hr/my-hr') },

  { path: '/expenses', title: 'Expenses', icon: 'file', group: 'Back office', nav: true, perm: 'expenses.view', load: page('expenses/expenses') },
  { path: '/accounts', title: 'Cash & bank', icon: 'bank', group: 'Back office', nav: true, perm: 'accounts.view', load: page('accounts/accounts') },
  { path: '/day-close', title: 'Day close', icon: 'lock', group: 'Back office', nav: true, perm: 'accounts.view', load: page('accounts/day-close') },

  { path: '/reports', title: 'Reports', icon: 'chart', group: 'Back office', nav: true, perm: 'reports.view', load: page('reports/reports') },

  { path: '/setup', title: 'Station setup', icon: 'layers', group: 'System', nav: true, perm: 'setup.view', load: page('setup/setup') },
  { path: '/settings', title: 'Settings', icon: 'settings', group: 'System', nav: true, perm: 'settings.edit', load: page('settings/settings') },
  { path: '/audit', title: 'Audit log', icon: 'shield', group: 'System', nav: true, perm: 'settings.edit', load: page('settings/audit') },
];
