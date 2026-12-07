// Seed master data: settings, products, tanks, nozzles, people, partners, HR setup.
import { cylinderCalibration } from '../services/calc.js';
import { sid } from './random.js';
import { addDays } from '../core/time.js';

const rec = (prefix, data, createdAt) => ({ id: sid(prefix), createdAt, updatedAt: createdAt, ...data });

export function buildMasters(start) {
  const t0 = `${start}T00:00:00.000Z`;
  const r = (p, d) => rec(p, d, t0);

  const settings = [{
    id: 'settings', stationName: 'Harbor Point Fuel Station', address: '128 Coastal Highway, Harbor City', phone: '+1 555 0142',
    taxId: 'TX-88-2041937', currency: '₹', volumeUnit: 'L', varianceTolerancePct: 0.5, cashTolerance: 200, lowTankPct: 25, creditMode: 'block',
    theme: 'light', openingCash: 25000,
    shiftTemplates: [
      { name: 'Morning', start: '06:00', end: '14:00', breakMinutes: 30 },
      { name: 'Evening', start: '14:00', end: '22:00', breakMinutes: 30 },
      { name: 'Night', start: '22:00', end: '06:00', breakMinutes: 30 },
    ],
    hr: { graceMin: 10, otMultiplier: 1.5, maxWeeklyHours: 48, workingDays: 26, minRestHours: 8, shortagePolicy: 'capped', shortageCapPct: 10, payrollDay: 5 },
  }];

  const fuel = (code, name, color, price, cost) => r('pro', { code, name, kind: 'fuel', category: 'Fuel', unit: 'L', color, taxRate: 10, price, cost, active: true });
  const fuels = [fuel('U91', 'Unleaded 91', 'unleaded', 94.72, 90.95), fuel('P95', 'Premium 95', 'premium', 101.85, 97.40), fuel('DSL', 'Diesel', 'diesel', 87.62, 84.15)];
  const shopItem = ([code, name, kind, category, unit, price, cost, stockQty, reorderLevel]) => r('pro', { code, name, kind, category, unit, taxRate: 10, price, cost, stockQty, reorderLevel, active: true });
  const shop = [
    ['LUB-530-1', 'Engine Oil 5W-30, 1L', 'lube', 'Lubricants', 'btl', 450, 365, 46, 20],
    ['LUB-530-4', 'Engine Oil 5W-30, 4L', 'lube', 'Lubricants', 'btl', 1650, 1360, 22, 10],
    ['LUB-1540-5', 'Diesel Engine Oil 15W-40, 5L', 'lube', 'Lubricants', 'btl', 1850, 1530, 14, 8],
    ['LUB-GEAR', 'Gear Oil 80W-90, 1L', 'lube', 'Lubricants', 'btl', 420, 335, 18, 8],
    ['CC-COOL', 'Coolant Premix, 4L', 'shop', 'Car care', 'btl', 650, 505, 25, 10],
    ['CC-BRAKE', 'Brake Fluid DOT4, 500ml', 'shop', 'Car care', 'btl', 320, 245, 6, 10],
    ['CC-WASH', 'Screen Wash, 2L', 'shop', 'Car care', 'btl', 180, 118, 40, 15],
    ['CC-SHAMPOO', 'Car Shampoo, 1L', 'shop', 'Car care', 'btl', 299, 205, 24, 10],
    ['CC-FRESH', 'Air Freshener', 'shop', 'Car care', 'pc', 199, 115, 60, 20],
    ['BV-WATER', 'Mineral Water, 500ml', 'shop', 'Beverages', 'btl', 20, 12.5, 220, 80],
    ['BV-ENERGY', 'Energy Drink, 250ml', 'shop', 'Beverages', 'can', 125, 94, 140, 60],
    ['BV-COFFEE', 'Coffee To Go', 'shop', 'Beverages', 'cup', 60, 22, 400, 100],
    ['SN-CHIPS', 'Potato Chips', 'shop', 'Snacks', 'pkt', 20, 14.2, 160, 60],
    ['SN-CHOC', 'Chocolate Bar', 'shop', 'Snacks', 'pc', 50, 37.5, 180, 60],
    ['SN-SANDW', 'Fresh Sandwich', 'shop', 'Snacks', 'pc', 120, 72, 35, 20],
  ].map(shopItem);
  const products = [...fuels, ...shop];
  const [u91, p95, dsl] = fuels;

  const tank = (code, product, capacity, dia) => r('tan', { code, productId: product.id, capacity, diameterMm: dia, safeFillPct: 95, lowPct: 25, calibration: cylinderCalibration(capacity, dia), active: true });
  const tanks = [tank('T1', u91, 30000, 2600), tank('T2', p95, 15000, 2200), tank('T3', dsl, 30000, 2600), tank('T4', dsl, 20000, 2400)];
  const [t1, t2, t3, t4] = tanks;
  const dispensers = ['D1', 'D2', 'D3', 'D4'].map((code, i) => r('dis', { code, make: i < 2 ? 'Tokheim Quantium' : 'Gilbarco Encore', active: true }));
  const nz = (d, number, t, totaliser) => r('noz', { dispenserId: d.id, number, tankId: t.id, totaliser, active: true });
  const nozzles = [
    nz(dispensers[0], 1, t1, 412880.4), nz(dispensers[0], 2, t3, 389112.7),
    nz(dispensers[1], 1, t1, 498231.1), nz(dispensers[1], 2, t2, 201554.9),
    nz(dispensers[2], 1, t3, 377420.3), nz(dispensers[2], 2, t2, 188903.6),
    nz(dispensers[3], 1, t4, 612004.8), nz(dispensers[3], 2, t4, 587330.2),
  ];

  const prices = [
    r('prc', { productId: u91.id, price: 94.20, effectiveFrom: `${addDays(start, -60)}T00:00:00.000Z`, note: 'Opening price' }),
    r('prc', { productId: p95.id, price: 101.85, effectiveFrom: `${addDays(start, -60)}T00:00:00.000Z`, note: 'Opening price' }),
    r('prc', { productId: dsl.id, price: 87.10, effectiveFrom: `${addDays(start, -60)}T00:00:00.000Z`, note: 'Opening price' }),
  ];

  const paymentMethods = [['cash', 'Cash'], ['card', 'Card'], ['mobile', 'Mobile / UPI'], ['credit', 'Credit account'], ['fleet', 'Fleet card']]
    .map(([code, name]) => r('pay', { code, name, active: true }));

  const suppliers = [
    r('sup', { name: 'Coastal Petroleum Supply', contact: 'Rachel Moore', phone: '+1 555 0190', email: 'orders@coastalpetro.example', taxId: 'TX-11-7730', termsDays: 7, openingBalance: 0, kind: 'Fuel' }),
    r('sup', { name: 'Metro Lubricants Ltd', contact: 'Ken Ito', phone: '+1 555 0177', email: 'sales@metrolube.example', taxId: 'TX-22-1184', termsDays: 30, openingBalance: 23500, kind: 'Lubricants' }),
    r('sup', { name: 'QuickMart Wholesale', contact: 'Dana Fox', phone: '+1 555 0123', email: 'b2b@quickmart.example', taxId: 'TX-35-9902', termsDays: 14, openingBalance: 0, kind: 'Shop' }),
  ];

  const cust = (name, type, creditLimit, termsDays, openingBalance, phone, weight) => r('cus', { name, type, creditLimit, termsDays, openingBalance, phone, email: `accounts@${name.toLowerCase().replace(/[^a-z]/g, '')}.example`, taxId: type === 'individual' ? '' : `TX-${Math.round(weight * 1000)}`, address: 'Harbor City', active: true, weight });
  const customers = [
    cust('Swift Logistics', 'fleet', 1200000, 15, 132000, '+1 555 0201', 30),
    cust('Blue Ocean Couriers', 'fleet', 650000, 15, 0, '+1 555 0202', 20),
    cust('Metro Construction', 'company', 825000, 30, 99000, '+1 555 0203', 15),
    cust('City Cabs Co.', 'fleet', 275000, 7, 52000, '+1 555 0204', 15),
    cust('GreenLeaf Farms', 'company', 440000, 30, 0, '+1 555 0205', 12),
    cust('Dr. Hannah Wright', 'individual', 80000, 30, 0, '+1 555 0206', 8),
  ];
  const plates = { 'Swift Logistics': ['SWL-101', 'SWL-102', 'SWL-118', 'SWL-120', 'SWL-131', 'SWL-140'], 'Blue Ocean Couriers': ['BOC-21', 'BOC-22', 'BOC-35', 'BOC-41'], 'Metro Construction': ['MCX-7', 'MCX-9', 'MCX-12'], 'City Cabs Co.': ['CAB-301', 'CAB-305', 'CAB-322', 'CAB-340', 'CAB-351'], 'GreenLeaf Farms': ['GLF-1', 'GLF-4'], 'Dr. Hannah Wright': ['HW-2024'] };
  const vehicles = customers.flatMap((c) => plates[c.name].map((plate, i) => r('veh', {
    customerId: c.id, plate, productId: c.name === 'City Cabs Co.' || c.name === 'Dr. Hannah Wright' ? u91.id : i % 4 === 3 ? u91.id : dsl.id, monthlyLimit: null, active: true,
  })));

  return { settings, products, tanks, dispensers, nozzles, prices, paymentMethods, suppliers, customers, vehicles, fuels: { u91, p95, dsl } };
}

export function buildPeople(hrStart) {
  const t0 = `${hrStart}T00:00:00.000Z`;
  const emp = (code, name, designation, department, salaryType, basic, allowances, joinDate, extra = {}) => rec('emp', {
    code, name, designation, department, employmentType: salaryType === 'daily' ? 'contract' : 'permanent', status: 'active',
    phone: `+1 555 ${String(3000 + Number(code.slice(-2)) * 7).padStart(4, '0')}`, address: 'Harbor City', dob: '1992-04-12', nationalId: `ID-${code.slice(-3)}48${code.slice(-2)}`,
    emergencyContact: { name: 'Family contact', phone: '+1 555 0999', relation: 'Spouse' },
    joinDate, exitDate: '', salaryType, basic, allowances, otMultiplier: 1.5, payMode: salaryType === 'daily' ? 'cash' : 'bank',
    bank: { name: 'First National', account: `****${code.slice(-2)}91`, branch: 'Harbor City' },
    documents: [{ type: 'National ID', number: `ID-${code.slice(-3)}48`, expiry: '2029-06-30' }], pin: `${code.slice(-2)}${code.slice(-2)}`, ...extra,
  }, t0);
  const std = [{ name: 'Housing', amount: 3500 }, { name: 'Transport', amount: 1500 }];
  const employees = [
    emp('EMP-001', 'Daniel Brooks', 'Manager', 'Office', 'monthly', 45000, [{ name: 'Housing', amount: 9000 }, { name: 'Transport', amount: 3000 }], '2019-03-01'),
    emp('EMP-002', 'Priya Nair', 'Accountant', 'Office', 'monthly', 35000, [{ name: 'Housing', amount: 7000 }, { name: 'Transport', amount: 2500 }], '2020-07-15'),
    emp('EMP-003', 'Marcus Lee', 'Supervisor', 'Forecourt', 'monthly', 26000, std, '2020-01-10'),
    emp('EMP-004', 'Sofia Alvarez', 'Cashier', 'Shop', 'monthly', 18000, std, '2021-05-03'),
    emp('EMP-005', 'Omar Haddad', 'Cashier', 'Shop', 'monthly', 18000, std, '2022-02-14'),
    emp('EMP-006', 'James Carter', 'Attendant', 'Forecourt', 'monthly', 15000, std, '2021-09-01'),
    emp('EMP-007', 'Aisha Bello', 'Attendant', 'Forecourt', 'monthly', 15000, std, '2022-06-20'),
    emp('EMP-008', 'Ravi Kumar', 'Attendant', 'Forecourt', 'monthly', 15000, std, '2023-01-09'),
    emp('EMP-009', 'Lucas Silva', 'Attendant', 'Forecourt', 'daily', 650, [], '2023-08-21'),
    emp('EMP-010', 'Mei Chen', 'Attendant', 'Forecourt', 'monthly', 15000, std, '2022-11-02'),
    emp('EMP-011', 'Tom Becker', 'Attendant', 'Forecourt', 'daily', 650, [], '2024-03-11'),
    emp('EMP-012', 'Peter Novak', 'Helper', 'Forecourt', 'daily', 550, [], '2024-07-01'),
  ];
  employees[5].documents.push({ type: 'Fuel handling certificate', number: 'FHC-2231', expiry: addDays(hrStart, 75) });
  employees[2].documents.push({ type: 'First aid certificate', number: 'FA-7781', expiry: '2027-08-31' });
  const users = [
    rec('usr', { name: 'Alex Morgan', role: 'admin', pin: '1111', employeeId: null, title: 'Station Owner', active: true }, t0),
    rec('usr', { name: 'Daniel Brooks', role: 'manager', pin: '2222', employeeId: employees[0].id, title: 'Station Manager', active: true }, t0),
    rec('usr', { name: 'Sofia Alvarez', role: 'cashier', pin: '3333', employeeId: employees[3].id, title: 'Cashier', active: true }, t0),
    rec('usr', { name: 'Priya Nair', role: 'accountant', pin: '4444', employeeId: employees[1].id, title: 'Accountant', active: true }, t0),
    rec('usr', { name: 'James Carter', role: 'staff', pin: '5555', employeeId: employees[5].id, title: 'Forecourt Attendant', active: true }, t0),
  ];
  const leaveTypes = [
    rec('lvt', { name: 'Annual leave', yearlyQuota: 21, paid: true, carryForward: true }, t0),
    rec('lvt', { name: 'Sick leave', yearlyQuota: 10, paid: true, carryForward: false }, t0),
    rec('lvt', { name: 'Casual leave', yearlyQuota: 6, paid: true, carryForward: false }, t0),
    rec('lvt', { name: 'Unpaid leave', yearlyQuota: 30, paid: false, carryForward: false }, t0),
  ];
  const incentiveRules = [
    rec('inc', { name: 'Forecourt volume bonus', type: 'perLitre', threshold: 1500, rate: 0.1, period: 'day', appliesTo: ['Attendant', 'Helper'], active: true }, t0),
    rec('inc', { name: 'Shop sales commission', type: 'pctShop', threshold: 0, rate: 2, period: 'month', appliesTo: ['Cashier'], active: true }, t0),
  ];
  const expenseCategories = ['Electricity', 'Maintenance', 'Rent', 'Internet & Phone', 'Cleaning', 'Security', 'Bank charges', 'Miscellaneous']
    .map((name) => rec('exc', { name, recurring: ['Rent', 'Internet & Phone', 'Security'].includes(name), defaultAmount: { Rent: 85000, 'Internet & Phone': 2500, Security: 30000 }[name] || 0 }, t0));
  const bankAccounts = [rec('bnk', { name: 'Operating Account', bank: 'First National Bank', number: '****4471', openingBalance: 2500000 }, t0)];
  return { employees, users, leaveTypes, incentiveRules, expenseCategories, bankAccounts };
}
