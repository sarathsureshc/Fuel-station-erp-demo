// Pure business formulas. No side effects, no DOM, no storage.
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const round3 = (n) => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
// Litres for a preset amount. At ~₹95/L one 0.001 L step is ₹0.09, so 3 decimals cannot
// reproduce every paisa; 6 decimals keep litres × price equal to the amount the customer asked for.
export const litresForAmount = (amount, price) => (price > 0 ? Math.round((amount / price) * 1e6) / 1e6 : 0);
export const sumBy = (rows, fn) => round2(rows.reduce((s, r) => s + (Number(fn(r)) || 0), 0));
export const groupBy = (rows, fn) => rows.reduce((acc, r) => {
  const k = fn(r);
  (acc[k] ||= []).push(r);
  return acc;
}, {});

// Meter sales of one nozzle reading.
export const nozzleLitres = (r) => (r.closing === null || r.closing === undefined ? 0 : round2(Math.max(0, r.closing - r.opening - (r.testLitres || 0))));

// Horizontal cylinder tank calibration chart (dip mm → litres), 21 points.
export function cylinderCalibration(capacity, diameterMm) {
  const r = diameterMm / 2;
  const full = Math.PI * r * r;
  return Array.from({ length: 21 }, (_, i) => {
    const mm = Math.round((diameterMm / 20) * i);
    const area = r * r * Math.acos((r - mm) / r) - (r - mm) * Math.sqrt(Math.max(0, 2 * r * mm - mm * mm));
    return { mm, litres: round2((area / full) * capacity) };
  });
}

// Linear interpolation on a calibration chart.
export function dipToLitres(chart, mm) {
  if (!chart?.length) return 0;
  if (mm <= chart[0].mm) return chart[0].litres;
  for (let i = 1; i < chart.length; i++) {
    const a = chart[i - 1];
    const b = chart[i];
    if (mm <= b.mm) return round2(a.litres + ((mm - a.mm) / (b.mm - a.mm)) * (b.litres - a.litres));
  }
  return chart.at(-1).litres;
}

export function litresToDip(chart, litres) {
  if (!chart?.length) return 0;
  for (let i = 1; i < chart.length; i++) {
    const a = chart[i - 1];
    const b = chart[i];
    if (litres <= b.litres) return Math.round(a.mm + ((litres - a.litres) / (b.litres - a.litres || 1)) * (b.mm - a.mm));
  }
  return chart.at(-1).mm;
}

export const variancePct = (variance, sales) => (sales ? round2((variance / sales) * 100) : 0);
export const taxIncluded = (gross, rate) => round2((gross * rate) / (100 + rate));
export const weightedAvgCost = (stockQty, wac, inQty, inCost) => {
  const total = Math.max(0, stockQty) + inQty;
  return total ? round3((Math.max(0, stockQty) * wac + inQty * inCost) / total) : inCost;
};

export function ageBucket(days) {
  if (days <= 30) return '0-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  return '90+';
}
export const AGE_BUCKETS = ['0-30', '31-60', '61-90', '90+'];

// HR formulas
export const workedHours = (inMin, outMin, breakMin) => round2(Math.max(0, outMin - inMin - (breakMin || 0)) / 60);
export const lateMinutes = (inMin, schedStartMin, grace) => (inMin - schedStartMin > grace ? Math.round(inMin - schedStartMin) : 0);
export const earlyMinutes = (outMin, schedEndMin) => Math.max(0, Math.round(schedEndMin - outMin));
export const overtimeHours = (worked, scheduled) => round2(Math.max(0, worked - scheduled));
export const hourlyRate = (monthlyFixed, workingDays, hoursPerDay) => round2(monthlyFixed / workingDays / hoursPerDay);
export const perLitreIncentive = (litres, threshold, rate) => round2(Math.max(0, litres - threshold) * rate);
