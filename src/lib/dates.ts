import {
  addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, eachDayOfInterval, endOfQuarter,
  endOfWeek, endOfYear, format, parseISO, startOfQuarter, startOfWeek, startOfYear,
} from 'date-fns';

export type PeriodKind = 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom';

export interface PeriodSpec {
  kind: PeriodKind;
  anchor: string; // YYYY-MM-DD, any day inside the period
  from?: string; // custom
  to?: string;
}

/** Inclusive day range, both "YYYY-MM-DD". */
export interface Range {
  from: string;
  to: string;
}

export interface PeriodOpts {
  weekStart: 0 | 1 | 6;
  monthStartDay: number;
}

const DAY = 'yyyy-MM-dd';
export const fmtDay = (d: Date) => format(d, DAY);
export const parseDay = (s: string) => parseISO(s.slice(0, 10));
export const dayOf = (s: string) => s.slice(0, 10);
export const todayStr = () => fmtDay(new Date());
export const nowLocal = () => format(new Date(), "yyyy-MM-dd'T'HH:mm:ss");
export const addDaysStr = (s: string, n: number) => fmtDay(addDays(parseDay(s), n));
export const diffDays = (a: string, b: string) => differenceInCalendarDays(parseDay(a), parseDay(b));
export const inRange = (day: string, r: Range | null) => !r || (day >= r.from && day <= r.to);

export function eachDay(r: Range): string[] {
  if (r.to < r.from) return [];
  return eachDayOfInterval({ start: parseDay(r.from), end: parseDay(r.to) }).map(fmtDay);
}

const clampStartDay = (n: number) => Math.min(28, Math.max(1, Math.floor(n) || 1));

/** Start of the "month" that contains `anchor`, honouring a custom month start day. */
function monthStart(anchor: Date, startDay: number): Date {
  const s = clampStartDay(startDay);
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  return anchor.getDate() >= s ? new Date(y, m, s) : new Date(y, m - 1, s);
}

export function periodRange(spec: PeriodSpec, opts: PeriodOpts): Range | null {
  const a = parseDay(spec.anchor);
  switch (spec.kind) {
    case 'all':
      return null;
    case 'custom': {
      const from = spec.from ?? spec.anchor;
      const to = spec.to ?? from;
      return from <= to ? { from, to } : { from: to, to: from };
    }
    case 'week': {
      const s = startOfWeek(a, { weekStartsOn: opts.weekStart });
      return { from: fmtDay(s), to: fmtDay(endOfWeek(a, { weekStartsOn: opts.weekStart })) };
    }
    case 'month': {
      const s = monthStart(a, opts.monthStartDay);
      const next = addMonths(s, 1);
      return { from: fmtDay(s), to: fmtDay(addDays(next, -1)) };
    }
    case 'quarter':
      return { from: fmtDay(startOfQuarter(a)), to: fmtDay(endOfQuarter(a)) };
    case 'year':
      return { from: fmtDay(startOfYear(a)), to: fmtDay(endOfYear(a)) };
  }
}

/** Move to the previous (-1) or next (+1) period. */
export function shiftPeriod(spec: PeriodSpec, dir: 1 | -1, opts: PeriodOpts): PeriodSpec {
  const r = periodRange(spec, opts);
  if (!r) return spec;
  const start = parseDay(r.from);
  switch (spec.kind) {
    case 'week':
      return { ...spec, anchor: fmtDay(addWeeks(start, dir)) };
    case 'month':
      return { ...spec, anchor: fmtDay(addMonths(start, dir)) };
    case 'quarter':
      return { ...spec, anchor: fmtDay(addMonths(start, 3 * dir)) };
    case 'year':
      return { ...spec, anchor: fmtDay(addYears(start, dir)) };
    case 'custom': {
      const len = diffDays(r.to, r.from) + 1;
      const from = addDaysStr(r.from, len * dir);
      return { ...spec, anchor: from, from, to: addDaysStr(r.to, len * dir) };
    }
    default:
      return spec;
  }
}

export function periodLabel(spec: PeriodSpec, opts: PeriodOpts): string {
  const r = periodRange(spec, opts);
  if (!r) return 'All time';
  const f = parseDay(r.from);
  const t = parseDay(r.to);
  switch (spec.kind) {
    case 'month':
      return clampStartDay(opts.monthStartDay) === 1
        ? format(f, 'MMMM yyyy')
        : `${format(f, 'd MMM')} – ${format(t, 'd MMM yyyy')}`;
    case 'quarter':
      return `Q${Math.floor(f.getMonth() / 3) + 1} ${f.getFullYear()}`;
    case 'year':
      return format(f, 'yyyy');
    default:
      return f.getFullYear() === t.getFullYear()
        ? `${format(f, 'd MMM')} – ${format(t, 'd MMM yyyy')}`
        : `${format(f, 'd MMM yyyy')} – ${format(t, 'd MMM yyyy')}`;
  }
}

export function formatDate(s: string, pattern: string): string {
  try {
    return format(parseISO(s), pattern);
  } catch {
    return s;
  }
}

export function weekdayLabel(day: string): string {
  return format(parseDay(day), 'EEEE');
}

/** Today / Yesterday / weekday-date label for list headers. */
export function dayHeading(day: string, pattern: string, today = todayStr()): string {
  const d = diffDays(today, day);
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${weekdayLabel(day).slice(0, 3)}, ${formatDate(day, pattern)}`;
}

/** Value for <input type="datetime-local"> from our local string. */
export const toInputDateTime = (s: string) => s.slice(0, 16);
export const fromInputDateTime = (s: string) => (s.length === 16 ? `${s}:00` : s);

/** Whole calendar months from `from` to `to`, at least 1 (used for "save per month" maths). */
export function monthsBetween(from: string, to: string): number {
  const a = parseDay(from);
  const b = parseDay(to);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  return Math.max(1, months + (b.getDate() >= a.getDate() ? 0 : -1));
}
