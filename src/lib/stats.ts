import { balancesByAccount } from './balances';
import { convertMinor, RateOverrides } from './convert';
import { dayOf, eachDay, inRange, Range, addDaysStr, parseDay } from './dates';
import { Account, Category, Label, MISSING_CATEGORY_ID, PaymentType, Rec, RecState, RecType, Settings } from './types';
import { format } from 'date-fns';

export interface Ctx {
  accounts: Map<string, Account>;
  categories: Map<string, Category>;
  labels: Map<string, Label>;
  base: string;
  rates: RateOverrides;
}

export function makeCtx(
  db: { accounts: Account[]; categories: Category[]; labels: Label[] }, settings: Settings,
): Ctx {
  return {
    accounts: new Map(db.accounts.map((a) => [a.id, a])),
    categories: new Map(db.categories.map((c) => [c.id, c])),
    labels: new Map(db.labels.map((l) => [l.id, l])),
    base: settings.baseCurrency,
    rates: settings.rates,
  };
}

/** Amount of a record (source side for transfers) in the base currency. */
export function amountInBase(rec: Rec, ctx: Ctx): number {
  const cur = ctx.accounts.get(rec.accountId)?.currency ?? ctx.base;
  return convertMinor(rec.amount, cur, ctx.base, ctx.rates);
}

/** Selected category ids plus all of their descendants. */
export function withDescendants(categories: Iterable<Category>, ids: string[]): Set<string> {
  const all = [...categories];
  const out = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) {
      if (c.parentId && out.has(c.parentId) && !out.has(c.id)) {
        out.add(c.id);
        grew = true;
      }
    }
  }
  return out;
}

export interface Filter {
  range?: Range | null;
  types?: RecType[];
  accountIds?: string[];
  categoryIds?: string[];
  labelIds?: string[];
  states?: RecState[];
  paymentTypes?: PaymentType[];
  text?: string;
  /** Inclusive bounds in base-currency minor units. */
  minAmount?: number;
  maxAmount?: number;
}

export function applyFilter(recs: Rec[], f: Filter, ctx: Ctx): Rec[] {
  const cats = f.categoryIds?.length ? withDescendants(ctx.categories.values(), f.categoryIds) : null;
  const text = f.text?.trim().toLowerCase();
  return recs.filter((r) => {
    if (!inRange(dayOf(r.date), f.range ?? null)) return false;
    if (f.types?.length && !f.types.includes(r.type)) return false;
    if (f.accountIds?.length && !f.accountIds.includes(r.accountId) && !(r.toAccountId && f.accountIds.includes(r.toAccountId))) return false;
    if (cats && !cats.has(r.categoryId ?? MISSING_CATEGORY_ID)) return false;
    if (f.labelIds?.length && !r.labelIds.some((l) => f.labelIds!.includes(l))) return false;
    if (f.states?.length && !f.states.includes(r.state)) return false;
    if (f.paymentTypes?.length && !f.paymentTypes.includes(r.paymentType)) return false;
    if (f.minAmount !== undefined || f.maxAmount !== undefined) {
      const v = amountInBase(r, ctx);
      if (f.minAmount !== undefined && v < f.minAmount) return false;
      if (f.maxAmount !== undefined && v > f.maxAmount) return false;
    }
    if (text) {
      const hay = [
        r.note, r.payee, ctx.categories.get(r.categoryId ?? '')?.name, ctx.accounts.get(r.accountId)?.name,
        ...r.labelIds.map((l) => ctx.labels.get(l)?.name),
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(text)) return false;
    }
    return true;
  });
}

/** Records that count toward income/expense statistics (transfers and excluded accounts are left out). */
export function statsRecords(recs: Rec[], ctx: Ctx): Rec[] {
  return recs.filter((r) => r.type !== 'transfer' && ctx.accounts.get(r.accountId)?.includeInStats !== false);
}

export function totals(recs: Rec[], ctx: Ctx) {
  let income = 0;
  let expense = 0;
  for (const r of statsRecords(recs, ctx)) {
    const v = amountInBase(r, ctx);
    if (r.type === 'income') income += v;
    else expense += v;
  }
  return { income, expense, net: income - expense };
}

function topAncestor(id: string, ctx: Ctx): string {
  let cur = ctx.categories.get(id);
  let guard = 0;
  while (cur?.parentId && ctx.categories.has(cur.parentId) && guard++ < 10) cur = ctx.categories.get(cur.parentId);
  return cur?.id ?? id;
}

export interface CategorySlice {
  id: string;
  value: number;
  count: number;
  /** Amount booked directly on the parent category (no subcategory). */
  direct: number;
  children: { id: string; value: number; count: number }[];
}

export function categoryBreakdown(recs: Rec[], type: 'expense' | 'income', ctx: Ctx): CategorySlice[] {
  const parents = new Map<string, CategorySlice>();
  for (const r of statsRecords(recs, ctx)) {
    if (r.type !== type) continue;
    const catId = r.categoryId ?? MISSING_CATEGORY_ID;
    const parentId = topAncestor(catId, ctx);
    const v = amountInBase(r, ctx);
    let p = parents.get(parentId);
    if (!p) { p = { id: parentId, value: 0, count: 0, direct: 0, children: [] }; parents.set(parentId, p); }
    p.value += v;
    p.count += 1;
    if (catId === parentId) p.direct += v;
    else {
      let c = p.children.find((x) => x.id === catId);
      if (!c) { c = { id: catId, value: 0, count: 0 }; p.children.push(c); }
      c.value += v;
      c.count += 1;
    }
  }
  const out = [...parents.values()];
  out.forEach((p) => p.children.sort((a, b) => b.value - a.value));
  return out.sort((a, b) => b.value - a.value);
}

export interface GroupTotal { key: string; value: number; count: number }

function groupBy(recs: Rec[], type: 'expense' | 'income', ctx: Ctx, keys: (r: Rec) => string[]): GroupTotal[] {
  const m = new Map<string, GroupTotal>();
  for (const r of statsRecords(recs, ctx)) {
    if (r.type !== type) continue;
    const v = amountInBase(r, ctx);
    for (const k of keys(r)) {
      const g = m.get(k) ?? { key: k, value: 0, count: 0 };
      g.value += v;
      g.count += 1;
      m.set(k, g);
    }
  }
  return [...m.values()].sort((a, b) => b.value - a.value);
}

export const byLabel = (recs: Rec[], type: 'expense' | 'income', ctx: Ctx) =>
  groupBy(recs, type, ctx, (r) => (r.labelIds.length ? r.labelIds : ['']));
export const byPayee = (recs: Rec[], type: 'expense' | 'income', ctx: Ctx) =>
  groupBy(recs, type, ctx, (r) => [r.payee.trim() || '']);
export const byAccount = (recs: Rec[], type: 'expense' | 'income', ctx: Ctx) =>
  groupBy(recs, type, ctx, (r) => [r.accountId]);

export interface FlowBucket { key: string; label: string; income: number; expense: number }

/** Income vs expense per day (short ranges) or per month, with empty buckets filled in. */
export function cashFlow(recs: Rec[], ctx: Ctx, range: Range, bucket: 'day' | 'month'): FlowBucket[] {
  const buckets = new Map<string, FlowBucket>();
  if (bucket === 'day') {
    for (const d of eachDay(range)) buckets.set(d, { key: d, label: format(parseDay(d), 'd'), income: 0, expense: 0 });
  } else {
    const start = parseDay(range.from);
    const end = parseDay(range.to);
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      const key = format(cursor, 'yyyy-MM');
      buckets.set(key, { key, label: format(cursor, 'MMM'), income: 0, expense: 0 });
      cursor.setMonth(cursor.getMonth() + 1);
    }
  }
  for (const r of statsRecords(recs, ctx)) {
    const day = dayOf(r.date);
    if (!inRange(day, range)) continue;
    const b = buckets.get(bucket === 'day' ? day : day.slice(0, 7));
    if (!b) continue;
    const v = amountInBase(r, ctx);
    if (r.type === 'income') b.income += v;
    else b.expense += v;
  }
  return [...buckets.values()];
}

export interface TrendPoint { date: string; balance: number }

/**
 * Total balance (non-archived accounts, base currency) at the end of each day of the range.
 * Converts per-account running balances each day, so the last point always equals the headline total.
 */
export function balanceTrend(accounts: Account[], recs: Rec[], ctx: Ctx, range: Range): TrendPoint[] {
  const active = accounts.filter((a) => !a.archived);
  const deltas = new Map<string, Map<string, number>>();
  for (const a of active) deltas.set(a.id, new Map());
  const add = (acc: string, day: string, v: number) => {
    const m = deltas.get(acc);
    if (m) m.set(day, (m.get(day) ?? 0) + v);
  };
  for (const r of recs) {
    const day = dayOf(r.date);
    if (day > range.to) continue;
    if (r.type === 'transfer') {
      add(r.accountId, day, -r.amount);
      if (r.toAccountId) add(r.toAccountId, day, r.toAmount ?? r.amount);
    } else add(r.accountId, day, r.type === 'income' ? r.amount : -r.amount);
  }
  const running = new Map<string, number>();
  const dayBefore = addDaysStr(range.from, -1);
  for (const a of active) {
    let b = a.initialBalance;
    for (const [d, v] of deltas.get(a.id)!) if (d <= dayBefore) b += v;
    running.set(a.id, b);
  }
  return eachDay(range).map((day) => {
    let total = 0;
    for (const a of active) {
      const v = deltas.get(a.id)!.get(day) ?? 0;
      const b = running.get(a.id)! + v;
      running.set(a.id, b);
      total += convertMinor(b, a.currency, ctx.base, ctx.rates);
    }
    return { date: day, balance: total };
  });
}

/** Keep at most `max` evenly spaced points (always keeping the last one). */
export function downsample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const step = Math.ceil(items.length / max);
  const out = items.filter((_, i) => i % step === 0);
  if (out[out.length - 1] !== items[items.length - 1]) out.push(items[items.length - 1]);
  return out;
}

/** Earliest/latest record day, or today when there are no records. */
export function recordSpan(recs: Rec[], today: string): Range {
  if (!recs.length) return { from: today, to: today };
  let min = dayOf(recs[0].date);
  let max = min;
  for (const r of recs) {
    const d = dayOf(r.date);
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { from: min, to: max > today ? max : today };
}

export { balancesByAccount };
