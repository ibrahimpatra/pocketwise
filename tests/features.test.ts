import { describe, expect, it } from 'vitest';
import { budgetProgress, budgetRange } from '@/lib/budgets';
import { csvToImportPlan, parseCSV, recordsToCSV, serializeCSV } from '@/lib/csv';
import { defaultCategories } from '@/lib/defaults';
import { allPending, nextPending, occurrenceDate, occurrencesUntil } from '@/lib/planned';
import {
  applyFilter, balanceTrend, cashFlow, categoryBreakdown, downsample, makeCtx, totals, withDescendants,
} from '@/lib/stats';
import { balancesByAccount, totalBalance } from '@/lib/balances';
import { DEFAULT_SETTINGS } from '@/lib/types';
import type { Account, Budget, Planned, Rec } from '@/lib/types';

const opts = { weekStart: 1 as const, monthStartDay: 1 };
const categories = defaultCategories();
const settings = { ...DEFAULT_SETTINGS, baseCurrency: 'USD', rates: { KWD: 0.3 } };

const acc = (id: string, currency: string, initialBalance = 0, extra: Partial<Account> = {}): Account => ({
  id, name: id, type: 'general', currency, initialBalance, color: '#000', icon: '💵',
  includeInStats: true, archived: false, order: 0, ...extra,
});
const rec = (p: Partial<Rec> & Pick<Rec, 'id' | 'type' | 'accountId' | 'amount' | 'date'>): Rec => ({
  categoryId: 'cat_missing', labelIds: [], note: '', payee: '', paymentType: 'cash', state: 'cleared', ...p,
});

const accounts = [acc('usd', 'USD', 100000), acc('kwd', 'KWD', 0), acc('hidden', 'USD', 0, { includeInStats: false })];
const ctx = makeCtx({ accounts, categories, labels: [{ id: 'L1', name: 'trip', color: '#000' }] }, settings);

const records: Rec[] = [
  rec({ id: '1', type: 'expense', accountId: 'usd', amount: 5000, categoryId: 'cat_food_groceries', date: '2026-12-02T09:00:00' }),
  rec({ id: '2', type: 'expense', accountId: 'usd', amount: 3000, categoryId: 'cat_food_restaurant', date: '2026-12-10T19:00:00', labelIds: ['L1'], payee: 'Pizza' }),
  rec({ id: '3', type: 'expense', accountId: 'usd', amount: 1000, categoryId: 'cat_food', date: '2026-12-11T19:00:00' }),
  rec({ id: '4', type: 'expense', accountId: 'kwd', amount: 3000, categoryId: 'cat_vehicle_fuel', date: '2026-12-12T08:00:00' }), // 3.000 KWD = 10 USD
  rec({ id: '5', type: 'income', accountId: 'usd', amount: 200000, categoryId: 'cat_income_wage', date: '2026-12-01T08:00:00' }),
  rec({ id: '6', type: 'transfer', accountId: 'usd', toAccountId: 'kwd', amount: 3000, toAmount: 900, categoryId: null, date: '2026-12-05T08:00:00' }),
  rec({ id: '7', type: 'expense', accountId: 'hidden', amount: 99999, categoryId: 'cat_shopping', date: '2026-12-06T08:00:00' }),
  rec({ id: '8', type: 'expense', accountId: 'usd', amount: 7000, categoryId: 'cat_food_groceries', date: '2026-11-15T09:00:00' }),
];

describe('stats', () => {
  const dec = { from: '2026-12-01', to: '2026-12-31' };
  it('totals exclude transfers and excluded accounts and convert currencies', () => {
    const r = applyFilter(records, { range: dec }, ctx);
    const t = totals(r, ctx);
    expect(t.income).toBe(200000);
    expect(t.expense).toBe(5000 + 3000 + 1000 + 1000); // kwd fuel = 10.00 USD
    expect(t.net).toBe(t.income - t.expense);
  });
  it('filters by category incl. descendants, labels, text, amount', () => {
    expect(applyFilter(records, { range: dec, categoryIds: ['cat_food'] }, ctx).map((r) => r.id).sort()).toEqual(['1', '2', '3']);
    expect(applyFilter(records, { labelIds: ['L1'] }, ctx).map((r) => r.id)).toEqual(['2']);
    expect(applyFilter(records, { text: 'pizza' }, ctx).map((r) => r.id)).toEqual(['2']);
    expect(applyFilter(records, { text: 'groceries' }, ctx).map((r) => r.id).sort()).toEqual(['1', '8']);
    expect(applyFilter(records, { types: ['income'], minAmount: 100000 }, ctx).map((r) => r.id)).toEqual(['5']);
    expect(applyFilter(records, { accountIds: ['kwd'] }, ctx).map((r) => r.id).sort()).toEqual(['4', '6']); // includes transfer into kwd
  });
  it('filters by payment type', () => {
    const mixed = [
      ...records,
      rec({ id: '9', type: 'expense', accountId: 'usd', amount: 100, date: '2026-12-15T09:00:00', paymentType: 'web' }),
    ];
    expect(applyFilter(mixed, { paymentTypes: ['web'] }, ctx).map((r) => r.id)).toEqual(['9']);
    expect(applyFilter(mixed, { paymentTypes: ['cash'] }, ctx)).toHaveLength(records.length);
    expect(applyFilter(mixed, { paymentTypes: ['cash', 'web'] }, ctx)).toHaveLength(mixed.length);
    expect(applyFilter(mixed, { paymentTypes: ['voucher'] }, ctx)).toHaveLength(0);
  });
  it('breaks expenses down by parent with children and direct amounts', () => {
    const r = applyFilter(records, { range: dec }, ctx);
    const b = categoryBreakdown(r, 'expense', ctx);
    const food = b.find((x) => x.id === 'cat_food')!;
    expect(food.value).toBe(9000);
    expect(food.direct).toBe(1000);
    expect(food.children.map((c) => c.id)).toEqual(['cat_food_groceries', 'cat_food_restaurant']);
    expect(b[0].id).toBe('cat_food');
    expect(b.find((x) => x.id === 'cat_vehicle')?.value).toBe(1000);
    expect(b.find((x) => x.id === 'cat_shopping')).toBeUndefined(); // hidden account excluded
  });
  it('builds daily and monthly cash flow with empty buckets', () => {
    const daily = cashFlow(records, ctx, dec, 'day');
    expect(daily).toHaveLength(31);
    expect(daily[0].income).toBe(200000);
    const monthly = cashFlow(records, ctx, { from: '2026-11-10', to: '2026-12-31' }, 'month');
    expect(monthly.map((m) => m.key)).toEqual(['2026-11', '2026-12']);
    expect(monthly[0].expense).toBe(7000);
  });
  it('balance trend ends exactly at the headline total', () => {
    const range = { from: '2026-11-01', to: '2026-12-20' };
    const trend = balanceTrend(accounts, records, ctx, range);
    expect(trend).toHaveLength(50);
    const bal = balancesByAccount(accounts, records, '2026-12-20');
    expect(trend[trend.length - 1].balance).toBe(totalBalance(accounts, bal, 'USD', settings.rates));
    // opening value on Nov 1 = initial balance
    expect(trend[0].balance).toBe(100000);
  });
  it('downsample keeps last point', () => {
    const items = Array.from({ length: 100 }, (_, i) => i);
    const d = downsample(items, 30);
    expect(d.length).toBeLessThanOrEqual(31);
    expect(d[d.length - 1]).toBe(99);
    expect(withDescendants(categories, ['cat_food']).has('cat_food_bar')).toBe(true);
  });
});

describe('budgets', () => {
  const base: Budget = {
    id: 'b', name: 'Food', amount: 20000, currency: 'USD', period: 'monthly',
    categoryIds: ['cat_food'], labelIds: [], accountIds: [],
  };
  it('computes ranges for each period type', () => {
    expect(budgetRange(base, '2026-12-20', opts)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(budgetRange({ ...base, period: 'weekly' }, '2026-12-20', opts)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(budgetRange({ ...base, period: 'quarterly' }, '2026-12-20', opts)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(budgetRange({ ...base, period: 'yearly' }, '2026-12-20', opts)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(budgetRange({ ...base, period: 'custom', from: '2026-12-31', to: '2026-12-01' }, '2026-12-20', opts))
      .toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('tracks spending incl. subcategories only within the period', () => {
    const p = budgetProgress(base, records, ctx, '2026-12-20', opts);
    expect(p.spent).toBe(9000);
    expect(p.remaining).toBe(11000);
    expect(p.pct).toBeCloseTo(45);
    expect(p.over).toBe(false);
    expect(p.daysLeft).toBe(12);
    expect(p.totalDays).toBe(31);
    expect(p.dailyAllowed).toBe(Math.floor(11000 / 12));
  });
  it('handles overspending, all-category budgets, labels and foreign currency', () => {
    const over = budgetProgress({ ...base, amount: 5000 }, records, ctx, '2026-12-20', opts);
    expect(over.over).toBe(true);
    expect(over.remaining).toBe(-4000);
    expect(over.dailyAllowed).toBe(0);
    const all = budgetProgress({ ...base, categoryIds: [] }, records, ctx, '2026-12-20', opts);
    expect(all.spent).toBe(9000 + 1000); // + fuel in KWD, hidden account excluded
    const lab = budgetProgress({ ...base, categoryIds: [], labelIds: ['L1'] }, records, ctx, '2026-12-20', opts);
    expect(lab.spent).toBe(3000);
    const kwd = budgetProgress({ ...base, currency: 'KWD', amount: 10000, categoryIds: ['cat_vehicle'] }, records, ctx, '2026-12-20', opts);
    expect(kwd.spent).toBe(3000);
  });
  it('is sane before and after the period', () => {
    const before = budgetProgress(base, records, ctx, '2026-11-20', opts);
    expect(before.spent).toBe(7000);
    const future = budgetProgress({ ...base, period: 'custom', from: '2027-01-01', to: '2027-01-10' }, records, ctx, '2026-12-20', opts);
    expect(future.daysLeft).toBe(10);
    expect(future.elapsedPct).toBe(0);
    const past = budgetProgress({ ...base, period: 'custom', from: '2026-01-01', to: '2026-01-10' }, records, ctx, '2026-12-20', opts);
    expect(past.daysLeft).toBe(0);
    expect(past.dailyAllowed).toBe(0);
  });
});

describe('planned payments', () => {
  const p = (over: Partial<Planned>): Planned => ({
    id: 'p', name: 'Rent', type: 'expense', accountId: 'usd', amount: 100, categoryId: 'cat_housing_rent', labelIds: [],
    payee: '', note: '', paymentType: 'other', startDate: '2026-01-31', repeat: { unit: 'month', every: 1 },
    confirmed: [], skipped: [], ...over,
  });
  it('does not drift on month ends', () => {
    expect(occurrenceDate(p({}), 0)).toBe('2026-01-31');
    expect(occurrenceDate(p({}), 1)).toBe('2026-02-28');
    expect(occurrenceDate(p({}), 2)).toBe('2026-03-31');
    expect(occurrenceDate(p({}), 3)).toBe('2026-04-30');
  });
  it('respects count, end date, one-time and intervals', () => {
    expect(occurrencesUntil(p({ count: 3 }), '2030-01-01')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    expect(occurrencesUntil(p({ endDate: '2026-03-30' }), '2030-01-01')).toEqual(['2026-01-31', '2026-02-28']);
    expect(occurrencesUntil(p({ repeat: { unit: 'none', every: 1 } }), '2030-01-01')).toEqual(['2026-01-31']);
    expect(occurrencesUntil(p({ repeat: { unit: 'week', every: 2 }, startDate: '2026-12-01' }), '2026-12-31'))
      .toEqual(['2026-12-01', '2026-12-15', '2026-12-29']);
    expect(occurrencesUntil(p({ startDate: '2027-01-01' }), '2026-12-31')).toEqual([]);
  });
  it('lists pending occurrences excluding confirmed and skipped, with statuses', () => {
    const plan = p({ startDate: '2026-10-20', confirmed: ['2026-10-20'], skipped: ['2026-11-20'] });
    const pend = allPending([plan], '2026-12-20', 31);
    expect(pend.map((x) => [x.date, x.status])).toEqual([['2026-12-20', 'due'], ['2027-01-20', 'upcoming']]);
    expect(nextPending(plan, '2026-12-21')).toBe('2027-01-20');
    expect(nextPending(p({ repeat: { unit: 'none', every: 1 }, confirmed: ['2026-01-31'] }), '2026-01-01')).toBeNull();
  });
});

describe('csv', () => {
  it('serializes and parses quotes, delimiters and newlines', () => {
    const rows = [['a', 'b,c', 'd"e'], ['line1\nline2', '', 'x;y']];
    expect(parseCSV(serializeCSV(rows))).toEqual(rows);
    expect(parseCSV('a;b\r\n1;2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('round-trips records through export and import', () => {
    const db = { records, accounts, categories, labels: [{ id: 'L1', name: 'trip', color: '#000' }] };
    const csv = recordsToCSV(db);
    const plan = csvToImportPlan(csv, db, 'USD');
    expect(plan.errors).toEqual([]);
    expect(plan.records).toHaveLength(records.length);
    expect(plan.newAccounts).toHaveLength(0);
    expect(plan.newLabels).toHaveLength(0);
    const orig = [...records].sort((a, b) => a.date.localeCompare(b.date));
    plan.records.forEach((r, i) => {
      expect(r.amount).toBe(orig[i].amount);
      expect(r.type).toBe(orig[i].type);
      expect(r.date).toBe(orig[i].date);
      expect(r.accountId).toBe(orig[i].accountId);
      expect(r.categoryId).toBe(orig[i].categoryId);
      expect(r.toAmount).toBe(orig[i].toAmount);
      expect(r.labelIds).toEqual(orig[i].labelIds);
    });
  });
  it('imports loosely formatted files and reports bad rows', () => {
    const csv = 'date;account;amount;category;note\n2026-12-01;Wallet;-12,50;Groceries;milk\n2026-12-02 10:30:00;Wallet;1,234.50;Wage, invoices;pay\nbad;Wallet;5;;x\n2026-12-03;Wallet;0;;x';
    const plan = csvToImportPlan(csv, { accounts: [], categories, labels: [] }, 'KWD');
    expect(plan.records).toHaveLength(2);
    expect(plan.newAccounts).toHaveLength(1);
    expect(plan.newAccounts[0].currency).toBe('KWD');
    expect(plan.records[0]).toMatchObject({ type: 'expense', amount: 12500, categoryId: 'cat_food_groceries' });
    expect(plan.records[1]).toMatchObject({ type: 'income', amount: 1234500, categoryId: 'cat_income_wage', date: '2026-12-02T10:30:00' });
    expect(plan.errors).toHaveLength(2);
  });
  it('rejects files without required columns', () => {
    expect(csvToImportPlan('foo,bar\n1,2', { accounts: [], categories, labels: [] }, 'USD').errors[0]).toMatch(/required/);
  });
});
