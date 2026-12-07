// Day close: date locking, checklist and frozen day snapshot.
import { db } from '../core/db.js';
import { addDays } from '../core/time.js';

export const closedUntil = () => db.meta().closedUntil || '';
export const isLocked = (date) => Boolean(date) && date <= closedUntil();

export function dayChecklist(date) {
  const shifts = db.filter('shifts', (s) => s.date === date);
  const tanks = db.filter('tanks', (t) => t.active !== false);
  const nextMorning = addDays(date, 1);
  const dips = db.filter('dips', (d) => d.date === nextMorning);
  const deposits = db.filter('bankTxns', (t) => t.date === date && t.type === 'deposit');
  return [
    { key: 'shifts', label: 'All shifts closed and approved', ok: shifts.length > 0 && shifts.every((s) => s.status === 'closed'), detail: `${shifts.filter((s) => s.status === 'closed').length}/${shifts.length} approved` },
    { key: 'dips', label: 'Closing dips recorded for every tank', ok: tanks.every((t) => dips.some((d) => d.tankId === t.id)), detail: `${new Set(dips.map((d) => d.tankId)).size}/${tanks.length} tanks` },
    { key: 'deposit', label: 'Cash deposited to bank', ok: deposits.length > 0, detail: deposits.length ? 'Recorded' : 'Optional', optional: true },
  ];
}

export function closeDay(date, snapshot) {
  if (isLocked(date)) throw new Error('Day already closed');
  const blocking = dayChecklist(date).filter((c) => !c.ok && !c.optional);
  if (blocking.length) throw new Error(`Cannot close: ${blocking.map((b) => b.label).join(', ')}`);
  db.insert('dayCloses', { date, closedAt: new Date().toISOString(), closedBy: db.meta().session, snapshot });
  db.setMeta({ closedUntil: date > closedUntil() ? date : closedUntil() });
}
