'use client';

import {
  createContext, ReactNode, useContext, useEffect, useMemo, useReducer, useRef, useState,
} from 'react';
import { useToast } from '@/components/toast';
import { convertMinor } from '@/lib/convert';
import { defaultCategories, SAVINGS_CATEGORY_ID } from '@/lib/defaults';
import { formatDate, fromInputDateTime, nowLocal, todayStr } from '@/lib/dates';
import { formatMoney, FormatOptions } from '@/lib/money';
import { uid } from '@/lib/id';
import { Ctx, makeCtx } from '@/lib/stats';
import {
  Account, Budget, COLLECTIONS, Col, DB, DEFAULT_SETTINGS, Debt, DebtPayment, Goal, GoalContribution, Label,
  MISSING_CATEGORY_ID, Planned, Rec, Settings, Template, Category, emptyDB,
} from '@/lib/types';
import { Backend, Entity, Op, Snapshot } from './backend';
import { createLocalBackend } from './local';

// ---------- transaction builder: collects writes so cascades are applied together ----------

class Tx {
  private puts = new Map<string, { col: Col; item: Entity }>();
  private dels = new Map<string, { col: Col; id: string }>();
  private settings: Settings | null = null;
  constructor(readonly db: DB) {}

  get<C extends Col>(col: C, id: string): DB[C][number] | undefined {
    const k = `${col}:${id}`;
    if (this.dels.has(k)) return undefined;
    const p = this.puts.get(k);
    if (p) return p.item as DB[C][number];
    return (this.db[col] as Entity[]).find((x) => x.id === id) as DB[C][number] | undefined;
  }
  put<C extends Col>(col: C, item: DB[C][number]) {
    const k = `${col}:${(item as Entity).id}`;
    this.dels.delete(k);
    this.puts.set(k, { col, item: item as Entity });
  }
  del(col: Col, id: string) {
    const k = `${col}:${id}`;
    this.puts.delete(k);
    this.dels.set(k, { col, id });
  }
  setSettings(s: Settings) { this.settings = s; }

  /** Delete records and undo anything that pointed at them (planned confirmations, debt payments, goal contributions). */
  removeRecords(ids: Iterable<string>) {
    for (const id of ids) {
      const r = this.get('records', id);
      if (!r) continue;
      this.del('records', id);
      if (r.plannedId && r.occurrence) {
        const p = this.get('planned', r.plannedId);
        if (p) this.put('planned', { ...p, confirmed: p.confirmed.filter((d) => d !== r.occurrence) });
      }
      if (r.debtId) {
        const d = this.get('debts', r.debtId);
        if (d) this.put('debts', { ...d, payments: d.payments.filter((p) => p.recId !== r.id) });
      }
      if (r.goalId) {
        const g = this.get('goals', r.goalId);
        if (g) this.put('goals', { ...g, contributions: g.contributions.filter((c) => c.recId !== r.id) });
      }
    }
  }

  ops(): Op[] {
    const out: Op[] = [];
    this.dels.forEach((d) => out.push({ t: 'del', col: d.col, id: d.id }));
    this.puts.forEach((p) => out.push({ t: 'put', col: p.col, item: p.item }));
    if (this.settings) out.push({ t: 'settings', value: this.settings });
    return out;
  }
}

// ---------- validation ----------

function normalizeRecord(r: Rec, db: DB): Rec {
  if (!Number.isInteger(r.amount) || r.amount <= 0) throw new Error('Amount must be greater than zero.');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(r.date)) throw new Error('Please choose a valid date and time.');
  const acc = db.accounts.find((a) => a.id === r.accountId);
  if (!acc) throw new Error('Please choose an account.');
  const date = fromInputDateTime(r.date);
  if (r.type === 'transfer') {
    const to = db.accounts.find((a) => a.id === r.toAccountId);
    if (!to) throw new Error('Please choose the destination account.');
    if (to.id === acc.id) throw new Error('Choose two different accounts for a transfer.');
    const toAmount = acc.currency === to.currency
      ? r.amount
      : r.toAmount ?? convertMinor(r.amount, acc.currency, to.currency, db.settings.rates);
    if (!Number.isInteger(toAmount) || toAmount <= 0) throw new Error('Destination amount must be greater than zero.');
    return { ...r, date, categoryId: null, toAmount };
  }
  const { toAccountId: _a, toAmount: _b, ...rest } = r;
  void _a; void _b;
  return { ...rest, date, categoryId: r.categoryId ?? MISSING_CATEGORY_ID };
}

// ---------- state ----------

interface State {
  cols: Partial<Record<Col, Entity[]>>;
  settings: Settings | null | undefined; // undefined = not loaded yet, null = no settings doc (new user)
}

type Action = { type: 'snap'; snap: Snapshot } | { type: 'reset' };

function reducer(state: State, a: Action): State {
  if (a.type === 'reset') return { cols: {}, settings: undefined };
  const s = a.snap;
  if (s.col === 'settings') {
    if (state.settings && s.settings && JSON.stringify(state.settings) === JSON.stringify(s.settings)) return state;
    return { ...state, settings: s.settings };
  }
  return { ...state, cols: { ...state.cols, [s.col]: s.items } };
}

// ---------- public API ----------

export interface Actions {
  saveRecord(r: Rec): boolean;
  deleteRecords(ids: string[]): boolean;
  saveAccount(a: Account): boolean;
  deleteAccount(id: string): boolean;
  reorderAccounts(orderedIds: string[]): boolean;
  saveCategory(c: Category): boolean;
  deleteCategory(id: string): boolean;
  resetCategories(): boolean;
  saveLabel(l: Label): boolean;
  deleteLabel(id: string): boolean;
  saveBudget(b: Budget): boolean;
  deleteBudget(id: string): boolean;
  savePlanned(p: Planned): boolean;
  deletePlanned(id: string): boolean;
  confirmOccurrence(plannedId: string, date: string): boolean;
  skipOccurrence(plannedId: string, date: string): boolean;
  saveDebt(d: Debt): boolean;
  deleteDebt(id: string): boolean;
  addDebtPayment(debtId: string, p: { amount: number; date: string; note: string; accountId?: string }): boolean;
  removeDebtPayment(debtId: string, paymentId: string): boolean;
  saveGoal(g: Goal): boolean;
  deleteGoal(id: string): boolean;
  addContribution(goalId: string, c: { amount: number; date: string; note: string; accountId?: string }): boolean;
  removeContribution(goalId: string, contributionId: string): boolean;
  saveTemplate(t: Template): boolean;
  deleteTemplate(id: string): boolean;
  updateSettings(patch: Partial<Settings>): boolean;
  importData(plan: { records: Rec[]; newAccounts: Account[]; newLabels: Label[] }): boolean;
  replaceAll(db: DB): boolean;
  wipe(): boolean;
  completeOnboarding(p: { baseCurrency: string; account: Omit<Account, 'id' | 'order' | 'archived' | 'includeInStats'> }): boolean;
}

interface StoreApi {
  db: DB;
  ctx: Ctx;
  ready: boolean;
  stalled: boolean;
  error: string | null;
  backendKind: 'firebase' | 'local' | null;
  actions: Actions;
}

const StoreCtx = createContext<StoreApi | null>(null);

function friendlyStoreError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code === 'permission-denied') return 'Permission denied by Firestore. Deploy firestore.rules and make sure you are signed in.';
  if (code === 'unavailable') return 'Cannot reach the server right now. Changes will sync when you are back online.';
  return (e as Error)?.message || 'Something went wrong.';
}

export function StoreProvider({ uid: userId, mode, children }: { uid: string; mode: 'firebase' | 'local'; children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { cols: {}, settings: undefined });
  const [backend, setBackend] = useState<Backend | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stalled, setStalled] = useState(false);
  const { notify } = useToast();

  // create backend
  useEffect(() => {
    let cancelled = false;
    dispatch({ type: 'reset' });
    setBackend(null);
    setError(null);
    (async () => {
      if (mode === 'local') {
        if (!cancelled) setBackend(createLocalBackend());
      } else {
        const { createFirebaseBackend } = await import('./firebase');
        if (!cancelled) setBackend(createFirebaseBackend(userId));
      }
    })().catch((e) => !cancelled && setError(friendlyStoreError(e)));
    return () => { cancelled = true; };
  }, [userId, mode]);

  // subscribe
  useEffect(() => {
    if (!backend) return;
    return backend.subscribe((snap) => dispatch({ type: 'snap', snap }), (e) => setError(friendlyStoreError(e)));
  }, [backend]);

  const ready = COLLECTIONS.every((c) => state.cols[c] !== undefined) && state.settings !== undefined;

  useEffect(() => {
    if (ready) { setStalled(false); return; }
    const t = setTimeout(() => setStalled(true), 8000);
    return () => clearTimeout(t);
  }, [ready, backend]);

  const db = useMemo<DB>(() => {
    const e = emptyDB();
    const g = <T,>(c: Col): T[] => (state.cols[c] ?? []) as unknown as T[];
    return {
      ...e,
      accounts: g<Account>('accounts'),
      categories: g<Category>('categories'),
      labels: g<Label>('labels'),
      records: g<Rec>('records'),
      budgets: g<Budget>('budgets'),
      planned: g<Planned>('planned'),
      debts: g<Debt>('debts'),
      goals: g<Goal>('goals'),
      templates: g<Template>('templates'),
      settings: { ...DEFAULT_SETTINGS, ...(state.settings ?? {}) },
    };
  }, [state]);

  const ctx = useMemo(() => makeCtx(db, db.settings), [db]);

  const dbRef = useRef(db);
  dbRef.current = db;
  const backendRef = useRef(backend);
  backendRef.current = backend;

  const actions = useMemo<Actions>(() => {
    /** Build a transaction, validate, and send it. Returns false (and shows a message) on validation errors. */
    const run = (build: (tx: Tx, db: DB) => void): boolean => {
      const be = backendRef.current;
      if (!be) { notify('Still connecting, try again in a moment.', 'error'); return false; }
      try {
        const tx = new Tx(dbRef.current);
        build(tx, dbRef.current);
        const ops = tx.ops();
        if (ops.length) be.commit(ops).catch((e) => notify(friendlyStoreError(e), 'error'));
        return true;
      } catch (e) {
        notify(friendlyStoreError(e), 'error');
        return false;
      }
    };

    const linkedRecord = (
      tx: Tx, db: DB, base: Pick<Rec, 'type' | 'categoryId' | 'payee' | 'note'> & { goalId?: string; debtId?: string },
      accountId: string, amount: number, currency: string, date: string,
    ): Rec => {
      const acc = db.accounts.find((a) => a.id === accountId);
      if (!acc) throw new Error('Account not found.');
      const rec: Rec = {
        id: uid(), accountId, amount: convertMinor(amount, currency, acc.currency, db.settings.rates),
        labelIds: [], date: date === todayStr() ? nowLocal() : `${date}T12:00:00`, paymentType: 'other', state: 'cleared', ...base,
      };
      if (rec.amount <= 0) throw new Error('Amount is too small to record in that account.');
      tx.put('records', rec);
      return rec;
    };

    return {
      saveRecord: (r) => run((tx, db) => tx.put('records', normalizeRecord(r, db))),
      deleteRecords: (ids) => run((tx) => tx.removeRecords(ids)),

      saveAccount: (a) => run((tx) => {
        if (!a.name.trim()) throw new Error('Please enter an account name.');
        tx.put('accounts', { ...a, name: a.name.trim() });
      }),
      deleteAccount: (id) => run((tx, db) => {
        tx.removeRecords(db.records.filter((r) => r.accountId === id || r.toAccountId === id).map((r) => r.id));
        db.budgets.forEach((b) => {
          if (b.accountIds.includes(id)) tx.put('budgets', { ...b, accountIds: b.accountIds.filter((x) => x !== id) });
        });
        db.planned.forEach((p) => { if (p.accountId === id || p.toAccountId === id) tx.del('planned', p.id); });
        db.templates.forEach((t) => { if (t.accountId === id || t.toAccountId === id) tx.del('templates', t.id); });
        if (db.settings.defaultAccountId === id) tx.setSettings({ ...db.settings, defaultAccountId: undefined });
        tx.del('accounts', id);
      }),
      reorderAccounts: (orderedIds) => run((tx, db) => {
        orderedIds.forEach((id, i) => {
          const a = db.accounts.find((x) => x.id === id);
          if (a && a.order !== i) tx.put('accounts', { ...a, order: i });
        });
      }),

      saveCategory: (c) => run((tx, db) => {
        if (!c.name.trim()) throw new Error('Please enter a category name.');
        if (c.parentId === c.id) throw new Error('A category cannot be its own parent.');
        const parent = c.parentId ? db.categories.find((x) => x.id === c.parentId) : null;
        if (c.parentId && !parent) throw new Error('Parent category not found.');
        if (parent?.parentId) throw new Error('Only one level of subcategories is supported.');
        if (c.parentId && db.categories.some((x) => x.parentId === c.id)) throw new Error('A category with subcategories cannot become a subcategory.');
        tx.put('categories', { ...c, name: c.name.trim(), kind: parent ? parent.kind : c.kind });
        if (!parent) db.categories.filter((x) => x.parentId === c.id).forEach((ch) => tx.put('categories', { ...ch, kind: c.kind }));
      }),
      deleteCategory: (id) => run((tx, db) => {
        const cat = db.categories.find((c) => c.id === id);
        if (!cat) return;
        const subtree = [cat, ...db.categories.filter((c) => c.parentId === id)];
        if (subtree.some((c) => c.system)) throw new Error('This category is required by the app and cannot be deleted.');
        const ids = new Set(subtree.map((c) => c.id));
        const target = cat.parentId ?? MISSING_CATEGORY_ID; // leaf -> its parent, top level -> "Missing category"
        db.records.forEach((r) => { if (r.categoryId && ids.has(r.categoryId)) tx.put('records', { ...r, categoryId: target }); });
        db.planned.forEach((p) => { if (p.categoryId && ids.has(p.categoryId)) tx.put('planned', { ...p, categoryId: target }); });
        db.templates.forEach((t) => { if (t.categoryId && ids.has(t.categoryId)) tx.put('templates', { ...t, categoryId: target }); });
        db.budgets.forEach((b) => {
          if (b.categoryIds.some((x) => ids.has(x))) tx.put('budgets', { ...b, categoryIds: b.categoryIds.filter((x) => !ids.has(x)) });
        });
        ids.forEach((x) => tx.del('categories', x));
      }),
      resetCategories: () => run((tx, db) => {
        const have = new Set(db.categories.map((c) => c.id));
        defaultCategories().filter((c) => !have.has(c.id)).forEach((c) => tx.put('categories', c));
      }),

      saveLabel: (l) => run((tx) => {
        if (!l.name.trim()) throw new Error('Please enter a label name.');
        tx.put('labels', { ...l, name: l.name.trim() });
      }),
      deleteLabel: (id) => run((tx, db) => {
        db.records.forEach((r) => { if (r.labelIds.includes(id)) tx.put('records', { ...r, labelIds: r.labelIds.filter((x) => x !== id) }); });
        db.budgets.forEach((b) => { if (b.labelIds.includes(id)) tx.put('budgets', { ...b, labelIds: b.labelIds.filter((x) => x !== id) }); });
        db.planned.forEach((p) => { if (p.labelIds.includes(id)) tx.put('planned', { ...p, labelIds: p.labelIds.filter((x) => x !== id) }); });
        db.templates.forEach((t) => { if (t.labelIds.includes(id)) tx.put('templates', { ...t, labelIds: t.labelIds.filter((x) => x !== id) }); });
        tx.del('labels', id);
      }),

      saveBudget: (b) => run((tx) => {
        if (!b.name.trim()) throw new Error('Please enter a budget name.');
        if (!Number.isInteger(b.amount) || b.amount <= 0) throw new Error('Budget amount must be greater than zero.');
        if (b.period === 'custom' && (!b.from || !b.to)) throw new Error('Choose start and end dates for the budget.');
        tx.put('budgets', { ...b, name: b.name.trim() });
      }),
      deleteBudget: (id) => run((tx) => tx.del('budgets', id)),

      savePlanned: (p) => run((tx, db) => {
        if (!p.name.trim()) throw new Error('Please enter a name.');
        if (!Number.isInteger(p.amount) || p.amount <= 0) throw new Error('Amount must be greater than zero.');
        if (!db.accounts.some((a) => a.id === p.accountId)) throw new Error('Please choose an account.');
        if (p.type === 'transfer') {
          if (!p.toAccountId || p.toAccountId === p.accountId || !db.accounts.some((a) => a.id === p.toAccountId)) {
            throw new Error('Choose two different accounts for a transfer.');
          }
        }
        if (p.endDate && p.endDate < p.startDate) throw new Error('End date is before the start date.');
        tx.put('planned', {
          ...p, name: p.name.trim(), categoryId: p.type === 'transfer' ? null : p.categoryId ?? MISSING_CATEGORY_ID,
          repeat: { unit: p.repeat.unit, every: Math.max(1, Math.floor(p.repeat.every) || 1) },
        });
      }),
      deletePlanned: (id) => run((tx) => tx.del('planned', id)),
      confirmOccurrence: (plannedId, date) => run((tx, db) => {
        const p = tx.get('planned', plannedId);
        if (!p) throw new Error('Planned payment not found.');
        if (p.confirmed.includes(date)) return;
        const acc = db.accounts.find((a) => a.id === p.accountId);
        if (!acc) throw new Error('The account for this payment no longer exists.');
        const rec = normalizeRecord({
          id: uid(), type: p.type, accountId: p.accountId, toAccountId: p.toAccountId, amount: p.amount, toAmount: p.toAmount,
          categoryId: p.categoryId, labelIds: p.labelIds, payee: p.payee, note: p.note || p.name, paymentType: p.paymentType,
          state: 'cleared', date: date === todayStr() ? nowLocal() : `${date}T12:00:00`, plannedId: p.id, occurrence: date,
        }, db);
        tx.put('records', rec);
        tx.put('planned', { ...p, confirmed: [...p.confirmed, date], skipped: p.skipped.filter((d) => d !== date) });
      }),
      skipOccurrence: (plannedId, date) => run((tx) => {
        const p = tx.get('planned', plannedId);
        if (!p || p.skipped.includes(date)) return;
        tx.put('planned', { ...p, skipped: [...p.skipped, date] });
      }),

      saveDebt: (d) => run((tx) => {
        if (!d.person.trim()) throw new Error('Please enter a name.');
        if (!Number.isInteger(d.amount) || d.amount <= 0) throw new Error('Amount must be greater than zero.');
        tx.put('debts', { ...d, person: d.person.trim() });
      }),
      deleteDebt: (id) => run((tx) => tx.del('debts', id)),
      addDebtPayment: (debtId, p) => run((tx, db) => {
        const d = tx.get('debts', debtId);
        if (!d) throw new Error('Debt not found.');
        if (!Number.isInteger(p.amount) || p.amount <= 0) throw new Error('Amount must be greater than zero.');
        const paid = d.payments.reduce((s, x) => s + x.amount, 0);
        if (p.amount > d.amount - paid) throw new Error('This is more than the remaining amount.');
        const payment: DebtPayment = { id: uid(), date: p.date, amount: p.amount, note: p.note, accountId: p.accountId };
        if (p.accountId) {
          const rec = linkedRecord(tx, db, {
            type: d.direction === 'owe' ? 'expense' : 'income', categoryId: MISSING_CATEGORY_ID, payee: d.person,
            note: p.note || (d.direction === 'owe' ? `Debt repayment to ${d.person}` : `Debt repayment from ${d.person}`), debtId: d.id,
          }, p.accountId, p.amount, d.currency, p.date);
          payment.recId = rec.id;
        }
        tx.put('debts', { ...d, payments: [...d.payments, payment] });
      }),
      removeDebtPayment: (debtId, paymentId) => run((tx) => {
        const d = tx.get('debts', debtId);
        const pay = d?.payments.find((x) => x.id === paymentId);
        if (!d || !pay) return;
        if (pay.recId) tx.del('records', pay.recId);
        tx.put('debts', { ...d, payments: d.payments.filter((x) => x.id !== paymentId) });
      }),

      saveGoal: (g) => run((tx) => {
        if (!g.name.trim()) throw new Error('Please enter a goal name.');
        if (!Number.isInteger(g.target) || g.target <= 0) throw new Error('Target must be greater than zero.');
        tx.put('goals', { ...g, name: g.name.trim() });
      }),
      deleteGoal: (id) => run((tx) => tx.del('goals', id)),
      addContribution: (goalId, c) => run((tx, db) => {
        const g = tx.get('goals', goalId);
        if (!g) throw new Error('Goal not found.');
        if (!Number.isInteger(c.amount) || c.amount === 0) throw new Error('Amount must not be zero.');
        const saved = g.contributions.reduce((s, x) => s + x.amount, 0);
        if (saved + c.amount < 0) throw new Error('You cannot withdraw more than what is saved.');
        const contribution: GoalContribution = { id: uid(), date: c.date, amount: c.amount, note: c.note, accountId: c.accountId };
        if (c.accountId) {
          const rec = linkedRecord(tx, db, {
            type: c.amount > 0 ? 'expense' : 'income',
            categoryId: c.amount > 0 && db.categories.some((x) => x.id === SAVINGS_CATEGORY_ID) ? SAVINGS_CATEGORY_ID : MISSING_CATEGORY_ID,
            payee: '',
            note: c.note || (c.amount > 0 ? `Saved for ${g.name}` : `Withdrawn from ${g.name}`), goalId: g.id,
          }, c.accountId, Math.abs(c.amount), g.currency, c.date);
          contribution.recId = rec.id;
        }
        tx.put('goals', { ...g, contributions: [...g.contributions, contribution] });
      }),
      removeContribution: (goalId, contributionId) => run((tx) => {
        const g = tx.get('goals', goalId);
        const c = g?.contributions.find((x) => x.id === contributionId);
        if (!g || !c) return;
        if (c.recId) tx.del('records', c.recId);
        tx.put('goals', { ...g, contributions: g.contributions.filter((x) => x.id !== contributionId) });
      }),

      saveTemplate: (t) => run((tx) => {
        if (!t.name.trim()) throw new Error('Please enter a template name.');
        tx.put('templates', { ...t, name: t.name.trim() });
      }),
      deleteTemplate: (id) => run((tx) => tx.del('templates', id)),

      updateSettings: (patch) => run((tx, db) => {
        const next = { ...db.settings, ...patch };
        next.monthStartDay = Math.min(28, Math.max(1, Math.floor(next.monthStartDay) || 1));
        tx.setSettings(next);
      }),

      importData: (plan) => run((tx) => {
        plan.newAccounts.forEach((a) => tx.put('accounts', a));
        plan.newLabels.forEach((l) => tx.put('labels', l));
        plan.records.forEach((r) => tx.put('records', r));
      }),
      replaceAll: (next) => run((tx, db) => {
        COLLECTIONS.forEach((c) => (db[c] as Entity[]).forEach((x) => tx.del(c, x.id)));
        COLLECTIONS.forEach((c) => (next[c] as Entity[]).forEach((x) => tx.put(c, x as never)));
        tx.setSettings({ ...DEFAULT_SETTINGS, ...next.settings, onboarded: true });
      }),
      wipe: () => run((tx, db) => {
        COLLECTIONS.forEach((c) => (db[c] as Entity[]).forEach((x) => tx.del(c, x.id)));
        tx.setSettings({ ...DEFAULT_SETTINGS });
      }),
      completeOnboarding: ({ baseCurrency, account }) => run((tx, db) => {
        if (!account.name.trim()) throw new Error('Please enter a name for your first account.');
        const have = new Set(db.categories.map((c) => c.id));
        defaultCategories().filter((c) => !have.has(c.id)).forEach((c) => tx.put('categories', c));
        tx.put('accounts', { ...account, name: account.name.trim(), id: uid(), order: 0, archived: false, includeInStats: true });
        tx.setSettings({ ...db.settings, baseCurrency, onboarded: true });
      }),
    };
  }, [notify]);

  const value = useMemo<StoreApi>(
    () => ({ db, ctx, ready, stalled, error, backendKind: backend?.kind ?? null, actions }),
    [db, ctx, ready, stalled, error, backend, actions],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore(): StoreApi {
  const v = useContext(StoreCtx);
  if (!v) throw new Error('useStore must be used inside <StoreProvider>');
  return v;
}

/** Formatting helpers bound to the user's settings. */
export function useFmt() {
  const { db } = useStore();
  const base = db.settings.baseCurrency;
  const pattern = db.settings.dateFormat;
  return useMemo(() => ({
    base,
    money: (minor: number, cur: string = base, o?: FormatOptions) => formatMoney(minor, cur, o),
    date: (s: string) => formatDate(s, pattern),
    pattern,
  }), [base, pattern]);
}

