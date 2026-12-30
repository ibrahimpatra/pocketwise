import { addDays, addMonths, addWeeks, addYears } from 'date-fns';
import { addDaysStr, fmtDay, parseDay } from './dates';
import { Planned } from './types';

const MAX_SCAN = 20000;

/** Date of the n-th (0-based) occurrence. Computed from the start date each time so month-end dates don't drift. */
export function occurrenceDate(p: Pick<Planned, 'startDate' | 'repeat'>, n: number): string {
  const start = parseDay(p.startDate);
  const every = Math.max(1, Math.floor(p.repeat.every) || 1);
  switch (p.repeat.unit) {
    case 'none': return p.startDate;
    case 'day': return fmtDay(addDays(start, n * every));
    case 'week': return fmtDay(addWeeks(start, n * every));
    case 'month': return fmtDay(addMonths(start, n * every));
    case 'year': return fmtDay(addYears(start, n * every));
  }
}

/** Every occurrence date up to and including `untilDay`, honouring end date and occurrence count. */
export function occurrencesUntil(p: Planned, untilDay: string): string[] {
  const out: string[] = [];
  const maxCount = p.repeat.unit === 'none' ? 1 : p.count && p.count > 0 ? p.count : Infinity;
  for (let n = 0; n < MAX_SCAN && n < maxCount; n++) {
    const d = occurrenceDate(p, n);
    if (d > untilDay) break;
    if (p.endDate && d > p.endDate) break;
    out.push(d);
    if (p.repeat.unit === 'none') break;
  }
  return out;
}

export type PendingStatus = 'overdue' | 'due' | 'upcoming';
export interface Pending { planned: Planned; date: string; status: PendingStatus }

/** Occurrences not yet confirmed or skipped, up to `horizonDay`. Past ones are "overdue", today's "due". */
export function pendingOccurrences(p: Planned, today: string, horizonDay: string): Pending[] {
  const done = new Set([...p.confirmed, ...p.skipped]);
  return occurrencesUntil(p, horizonDay)
    .filter((d) => !done.has(d))
    .map((date) => ({ planned: p, date, status: date < today ? 'overdue' : date === today ? 'due' : 'upcoming' }) as Pending);
}

export function allPending(planned: Planned[], today: string, horizonDays: number): Pending[] {
  const horizon = addDaysStr(today, horizonDays);
  return planned
    .flatMap((p) => pendingOccurrences(p, today, horizon))
    .sort((a, b) => a.date.localeCompare(b.date) || a.planned.name.localeCompare(b.planned.name));
}

export function describeRepeat(p: Pick<Planned, 'repeat' | 'count' | 'endDate'>): string {
  const { unit, every } = p.repeat;
  if (unit === 'none') return 'One time';
  const e = Math.max(1, every || 1);
  const base = e === 1 ? `Every ${unit}` : `Every ${e} ${unit}s`;
  const tail = p.count ? `, ${p.count} times` : p.endDate ? `, until ${p.endDate}` : '';
  return base + tail;
}

/** Next occurrence on or after `fromDay` that is still pending, or null when the series is finished. */
export function nextPending(p: Planned, fromDay: string): string | null {
  const done = new Set([...p.confirmed, ...p.skipped]);
  const maxCount = p.repeat.unit === 'none' ? 1 : p.count && p.count > 0 ? p.count : Infinity;
  for (let n = 0; n < MAX_SCAN && n < maxCount; n++) {
    const d = occurrenceDate(p, n);
    if (p.endDate && d > p.endDate) return null;
    if (d >= fromDay && !done.has(d)) return d;
  }
  return null;
}
