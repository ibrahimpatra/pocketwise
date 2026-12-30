import { describe, expect, it } from 'vitest';
import { evaluate, isExpression } from '@/lib/calc';
import { convertMinor } from '@/lib/convert';
import { formatMoney, minorToInput, toMinor, fromMinor } from '@/lib/money';
import { periodRange, shiftPeriod, periodLabel, monthsBetween, diffDays } from '@/lib/dates';
import { balancesByAccount, totalBalance } from '@/lib/balances';
import { defaultCategories } from '@/lib/defaults';
import type { Account, Rec } from '@/lib/types';

const opts = { weekStart: 1 as const, monthStartDay: 1 };

describe('money', () => {
  it('converts to minor units with correct decimals and rounding', () => {
    expect(toMinor(12.34, 'USD')).toBe(1234);
    expect(toMinor(1.005, 'USD')).toBe(101); // classic float trap
    expect(toMinor(0.1 + 0.2, 'USD')).toBe(30);
    expect(toMinor(1.2345, 'KWD')).toBe(1235);
    expect(toMinor(500, 'JPY')).toBe(500);
    expect(toMinor(-1.005, 'USD')).toBe(-101);
    expect(toMinor(NaN, 'USD')).toBe(0);
  });
  it('round-trips and formats', () => {
    expect(fromMinor(12345, 'USD')).toBe(123.45);
    expect(minorToInput(12345, 'USD')).toBe('123.45');
    expect(minorToInput(12300, 'USD')).toBe('123');
    expect(minorToInput(1500, 'KWD')).toBe('1.5');
    expect(minorToInput(0, 'USD')).toBe('0');
    expect(formatMoney(1234567, 'USD')).toContain('12,345.67');
    expect(formatMoney(-1500, 'KWD')).toMatch(/^-.*1\.500$/);
    expect(formatMoney(5, 'USD', { signed: true, plain: true })).toBe('+0.05');
  });
});

describe('calc', () => {
  it('evaluates expressions safely', () => {
    expect(evaluate('12+3.5*2')).toBe(19);
    expect(evaluate('(1+2)×3')).toBe(9);
    expect(evaluate('10÷4')).toBe(2.5);
    expect(evaluate('-5+2')).toBe(-3);
    expect(evaluate('1,5+1')).toBe(2.5);
    expect(evaluate('12+')).toBeNull();
    expect(evaluate('1/0')).toBeNull();
    expect(evaluate('abc')).toBeNull();
    expect(evaluate('process.exit()')).toBeNull();
    expect(evaluate('')).toBeNull();
    expect(isExpression('12+3')).toBe(true);
    expect(isExpression('-12')).toBe(false);
  });
});

describe('convert', () => {
  it('is exact for the same currency and symmetric-ish otherwise', () => {
    expect(convertMinor(12345, 'USD', 'USD')).toBe(12345);
    const rates = { KWD: 0.3, USD: 1 };
    expect(convertMinor(10000, 'USD', 'KWD', rates)).toBe(30000); // 100 USD -> 30.000 KWD
    expect(convertMinor(30000, 'KWD', 'USD', rates)).toBe(10000);
    expect(convertMinor(100, 'USD', 'JPY', { JPY: 150 })).toBe(150); // 1.00 USD -> 150 JPY
  });
});

describe('periods', () => {
  it('computes month, week, quarter, year', () => {
    expect(periodRange({ kind: 'month', anchor: '2026-12-20' }, opts)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange({ kind: 'month', anchor: '2026-02-10' }, opts)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange({ kind: 'week', anchor: '2026-12-20' }, opts)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(periodRange({ kind: 'week', anchor: '2026-12-20' }, { ...opts, weekStart: 0 })).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(periodRange({ kind: 'quarter', anchor: '2026-11-05' }, opts)).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(periodRange({ kind: 'year', anchor: '2026-06-01' }, opts)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange({ kind: 'all', anchor: '2026-06-01' }, opts)).toBeNull();
  });
  it('supports a custom month start day (salary month)', () => {
    const o = { weekStart: 1 as const, monthStartDay: 25 };
    expect(periodRange({ kind: 'month', anchor: '2026-12-20' }, o)).toEqual({ from: '2026-11-25', to: '2026-12-24' });
    expect(periodRange({ kind: 'month', anchor: '2026-12-25' }, o)).toEqual({ from: '2026-12-25', to: '2027-01-24' });
    expect(periodRange({ kind: 'month', anchor: '2027-01-10' }, o)).toEqual({ from: '2026-12-25', to: '2027-01-24' });
  });
  it('shifts across year boundaries and custom ranges', () => {
    const next = shiftPeriod({ kind: 'month', anchor: '2026-12-20' }, 1, opts);
    expect(periodRange(next, opts)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    const prev = shiftPeriod({ kind: 'month', anchor: '2026-03-31' }, -1, opts);
    expect(periodRange(prev, opts)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    const c = shiftPeriod({ kind: 'custom', anchor: '2026-01-01', from: '2026-01-01', to: '2026-01-10' }, 1, opts);
    expect(periodRange(c, opts)).toEqual({ from: '2026-01-11', to: '2026-01-20' });
    expect(periodLabel({ kind: 'quarter', anchor: '2026-12-01' }, opts)).toBe('Q4 2026');
  });
  it('monthsBetween and diffDays', () => {
    expect(monthsBetween('2026-01-15', '2026-04-15')).toBe(3);
    expect(monthsBetween('2026-01-15', '2026-04-14')).toBe(2);
    expect(monthsBetween('2026-01-15', '2026-01-20')).toBe(1);
    expect(diffDays('2026-03-01', '2026-02-28')).toBe(1);
  });
});

const acc = (id: string, currency: string, initialBalance: number, extra: Partial<Account> = {}): Account => ({
  id, name: id, type: 'general', currency, initialBalance, color: '#000', icon: '💵',
  includeInStats: true, archived: false, order: 0, ...extra,
});
const rec = (p: Partial<Rec> & Pick<Rec, 'id' | 'type' | 'accountId' | 'amount' | 'date'>): Rec => ({
  categoryId: 'cat_missing', labelIds: [], note: '', payee: '', paymentType: 'cash', state: 'cleared', ...p,
});

describe('balances', () => {
  const accounts = [acc('a', 'USD', 100000), acc('k', 'KWD', 50000), acc('old', 'USD', 999, { archived: true })];
  const recs: Rec[] = [
    rec({ id: '1', type: 'expense', accountId: 'a', amount: 2500, date: '2026-12-01T10:00:00' }),
    rec({ id: '2', type: 'income', accountId: 'a', amount: 10000, date: '2026-12-02T10:00:00' }),
    rec({ id: '3', type: 'transfer', accountId: 'a', toAccountId: 'k', amount: 3000, toAmount: 900, categoryId: null, date: '2026-12-03T10:00:00' }),
    rec({ id: '4', type: 'expense', accountId: 'a', amount: 1, date: '2027-01-01T10:00:00' }), // future
  ];
  it('computes per-account balances incl. cross-currency transfers and ignores future records', () => {
    const b = balancesByAccount(accounts, recs, '2026-12-20');
    expect(b.get('a')).toBe(100000 - 2500 + 10000 - 3000);
    expect(b.get('k')).toBe(50000 + 900);
    expect(balancesByAccount(accounts, recs).get('a')).toBe(100000 - 2500 + 10000 - 3000 - 1);
  });
  it('handles a self-transfer without double counting', () => {
    const r = rec({ id: 's', type: 'transfer', accountId: 'a', toAccountId: 'a', amount: 500, categoryId: null, date: '2026-12-01T00:00:00' });
    expect(balancesByAccount([acc('a', 'USD', 0)], [r]).get('a')).toBe(0);
  });
  it('totals non-archived accounts in the base currency', () => {
    const b = balancesByAccount(accounts, recs, '2026-12-20');
    const total = totalBalance(accounts, b, 'USD', { KWD: 0.3 });
    // a = 1045.00 USD, k = 509.000 KWD = 1696.67 USD
    expect(total).toBe(104500 + convertMinor(50900, 'KWD', 'USD', { KWD: 0.3 }));
  });
});

describe('default categories', () => {
  const cats = defaultCategories();
  it('has unique ids, valid parents and a system Missing category', () => {
    const ids = new Set(cats.map((c) => c.id));
    expect(ids.size).toBe(cats.length);
    for (const c of cats) if (c.parentId) expect(ids.has(c.parentId)).toBe(true);
    expect(cats.find((c) => c.id === 'cat_missing')?.system).toBe(true);
    expect(cats.filter((c) => !c.parentId).length).toBe(11);
    expect(cats.length).toBeGreaterThan(80);
  });
});
