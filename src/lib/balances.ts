import { convertMinor, RateOverrides } from './convert';
import { dayOf } from './dates';
import { Account, Rec } from './types';

/** Signed effect of a record on one account, in that account's currency minor units. */
export function recordEffect(rec: Rec, accountId: string): number {
  switch (rec.type) {
    case 'income':
      return rec.accountId === accountId ? rec.amount : 0;
    case 'expense':
      return rec.accountId === accountId ? -rec.amount : 0;
    case 'transfer': {
      let v = 0;
      if (rec.accountId === accountId) v -= rec.amount;
      if (rec.toAccountId === accountId) v += rec.toAmount ?? rec.amount;
      return v;
    }
  }
}

/** Current balance of every account (initial balance + records dated on or before `asOfDay`). */
export function balancesByAccount(accounts: Account[], records: Rec[], asOfDay?: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of accounts) m.set(a.id, a.initialBalance);
  for (const r of records) {
    if (asOfDay && dayOf(r.date) > asOfDay) continue;
    if (r.type === 'transfer') {
      if (m.has(r.accountId)) m.set(r.accountId, m.get(r.accountId)! - r.amount);
      if (r.toAccountId && m.has(r.toAccountId)) m.set(r.toAccountId, m.get(r.toAccountId)! + (r.toAmount ?? r.amount));
    } else if (m.has(r.accountId)) {
      m.set(r.accountId, m.get(r.accountId)! + (r.type === 'income' ? r.amount : -r.amount));
    }
  }
  return m;
}

/** Total balance of all non-archived accounts, in `base` currency. */
export function totalBalance(
  accounts: Account[], balances: Map<string, number>, base: string, rates: RateOverrides,
): number {
  let sum = 0;
  for (const a of accounts) {
    if (a.archived) continue;
    sum += convertMinor(balances.get(a.id) ?? 0, a.currency, base, rates);
  }
  return sum;
}
