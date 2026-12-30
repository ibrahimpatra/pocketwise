import { convertMinor } from './convert';
import { addDaysStr, dayOf, diffDays, inRange, parseDay, fmtDay, PeriodOpts, Range } from './dates';
import { Ctx, withDescendants } from './stats';
import { Budget, MISSING_CATEGORY_ID, Rec } from './types';
import { addMonths, endOfQuarter, endOfWeek, endOfYear, startOfQuarter, startOfWeek, startOfYear } from 'date-fns';

/** The concrete date range a budget covers on `today`. */
export function budgetRange(b: Budget, today: string, opts: PeriodOpts): Range {
  const t = parseDay(today);
  switch (b.period) {
    case 'weekly':
      return {
        from: fmtDay(startOfWeek(t, { weekStartsOn: opts.weekStart })),
        to: fmtDay(endOfWeek(t, { weekStartsOn: opts.weekStart })),
      };
    case 'monthly': {
      const s = Math.min(28, Math.max(1, opts.monthStartDay || 1));
      const start = t.getDate() >= s ? new Date(t.getFullYear(), t.getMonth(), s) : new Date(t.getFullYear(), t.getMonth() - 1, s);
      return { from: fmtDay(start), to: addDaysStr(fmtDay(addMonths(start, 1)), -1) };
    }
    case 'quarterly':
      return { from: fmtDay(startOfQuarter(t)), to: fmtDay(endOfQuarter(t)) };
    case 'yearly':
      return { from: fmtDay(startOfYear(t)), to: fmtDay(endOfYear(t)) };
    case 'custom': {
      const from = b.from ?? today;
      const to = b.to ?? from;
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

export interface BudgetProgress {
  range: Range;
  spent: number;
  remaining: number; // may be negative when overspent
  pct: number; // 0..∞ (can exceed 100)
  over: boolean;
  daysLeft: number; // including today
  totalDays: number;
  /** Share of the period that has elapsed, 0..100. */
  elapsedPct: number;
  /** What can still be spent per remaining day (0 when overspent or finished). */
  dailyAllowed: number;
}

export function budgetMatches(b: Budget, r: Rec, ctx: Ctx, cats: Set<string> | null): boolean {
  if (r.type !== 'expense') return false;
  if (ctx.accounts.get(r.accountId)?.includeInStats === false) return false;
  if (cats && !cats.has(r.categoryId ?? MISSING_CATEGORY_ID)) return false;
  if (b.labelIds.length && !r.labelIds.some((l) => b.labelIds.includes(l))) return false;
  if (b.accountIds.length && !b.accountIds.includes(r.accountId)) return false;
  return true;
}

export function budgetProgress(b: Budget, recs: Rec[], ctx: Ctx, today: string, opts: PeriodOpts): BudgetProgress {
  const range = budgetRange(b, today, opts);
  const cats = b.categoryIds.length ? withDescendants(ctx.categories.values(), b.categoryIds) : null;
  let spent = 0;
  for (const r of recs) {
    if (!inRange(dayOf(r.date), range)) continue;
    if (!budgetMatches(b, r, ctx, cats)) continue;
    const cur = ctx.accounts.get(r.accountId)?.currency ?? b.currency;
    spent += convertMinor(r.amount, cur, b.currency, ctx.rates);
  }
  const totalDays = diffDays(range.to, range.from) + 1;
  let daysLeft: number;
  if (today < range.from) daysLeft = totalDays;
  else if (today > range.to) daysLeft = 0;
  else daysLeft = diffDays(range.to, today) + 1;
  const elapsedDays = today < range.from ? 0 : Math.min(totalDays, diffDays(today, range.from) + 1);
  const remaining = b.amount - spent;
  return {
    range,
    spent,
    remaining,
    pct: b.amount > 0 ? (spent / b.amount) * 100 : spent > 0 ? 100 : 0,
    over: spent > b.amount,
    daysLeft,
    totalDays,
    elapsedPct: (elapsedDays / totalDays) * 100,
    dailyAllowed: remaining > 0 && daysLeft > 0 ? Math.floor(remaining / daysLeft) : 0,
  };
}
