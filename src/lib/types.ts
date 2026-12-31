export type RecType = 'income' | 'expense' | 'transfer';
export type AccountType =
  | 'general' | 'cash' | 'current' | 'credit' | 'savings' | 'bonus'
  | 'insurance' | 'investment' | 'loan' | 'mortgage' | 'overdraft' | 'other';
export type PaymentType = 'cash' | 'debit_card' | 'credit_card' | 'transfer' | 'voucher' | 'mobile' | 'web' | 'other';
export type RecState = 'reconciled' | 'cleared' | 'uncleared';
export type CategoryKind = 'expense' | 'income' | 'both';
export type BudgetPeriod = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';
export type RepeatUnit = 'none' | 'day' | 'week' | 'month' | 'year';
export type DateFormat = 'dd/MM/yyyy' | 'MM/dd/yyyy' | 'yyyy-MM-dd';

/** All money amounts are integers in the minor unit of the relevant currency (e.g. fils for KWD). */
export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  initialBalance: number;
  color: string;
  icon: string;
  includeInStats: boolean;
  archived: boolean;
  creditLimit?: number;
  order: number;
}

export interface Category {
  id: string;
  name: string;
  parentId: string | null;
  kind: CategoryKind;
  color: string;
  icon: string;
  order: number;
  system?: boolean;
}

export interface Label {
  id: string;
  name: string;
  color: string;
}

/** Dates are local wall-clock strings: "YYYY-MM-DDTHH:mm:ss" (no timezone), sortable as text. */
export interface Rec {
  id: string;
  type: RecType;
  accountId: string;
  toAccountId?: string;
  amount: number; // always > 0, minor units of the account currency
  toAmount?: number; // transfers only, minor units of the destination account currency
  categoryId: string | null; // null only for transfers
  labelIds: string[];
  date: string;
  note: string;
  payee: string;
  paymentType: PaymentType;
  state: RecState;
  plannedId?: string;
  occurrence?: string; // YYYY-MM-DD of the planned occurrence this record confirmed
  debtId?: string;
  goalId?: string;
}

export interface Budget {
  id: string;
  name: string;
  amount: number; // minor units of `currency`
  currency: string;
  period: BudgetPeriod;
  from?: string; // custom period, YYYY-MM-DD
  to?: string;
  categoryIds: string[]; // empty = all expenses
  labelIds: string[]; // empty = any
  accountIds: string[]; // empty = all
}

export interface Repeat {
  unit: RepeatUnit;
  every: number;
}

export interface Planned {
  id: string;
  name: string;
  type: RecType;
  accountId: string;
  toAccountId?: string;
  amount: number;
  toAmount?: number;
  categoryId: string | null;
  labelIds: string[];
  payee: string;
  note: string;
  paymentType: PaymentType;
  startDate: string; // YYYY-MM-DD
  repeat: Repeat;
  endDate?: string; // YYYY-MM-DD inclusive
  count?: number; // max number of occurrences
  confirmed: string[]; // occurrence dates already turned into records
  skipped: string[];
}

export interface DebtPayment {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note: string;
  accountId?: string;
  recId?: string;
}

export interface Debt {
  id: string;
  person: string;
  direction: 'owe' | 'owed'; // owe = I owe them, owed = they owe me
  amount: number;
  currency: string;
  dueDate?: string;
  note: string;
  createdAt: string;
  payments: DebtPayment[];
}

export interface GoalContribution {
  id: string;
  date: string;
  amount: number; // positive = deposit, negative = withdrawal
  note: string;
  accountId?: string;
  recId?: string;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  currency: string;
  deadline?: string;
  color: string;
  icon: string;
  contributions: GoalContribution[];
}

export interface Template {
  id: string;
  name: string;
  type: RecType;
  accountId: string;
  toAccountId?: string;
  amount: number;
  categoryId: string | null;
  labelIds: string[];
  payee: string;
  note: string;
}

export interface Settings {
  baseCurrency: string;
  theme: 'system' | 'light' | 'dark';
  weekStart: 0 | 1 | 6;
  monthStartDay: number; // 1..28
  dateFormat: DateFormat;
  rates: Record<string, number>; // overrides: units of currency per 1 USD
  ratesUpdatedAt: string | null;
  onboarded: boolean;
  /** Account preselected for new records. When unset, the last used account (per device) is used. */
  defaultAccountId?: string;
}

export interface DB {
  accounts: Account[];
  categories: Category[];
  labels: Label[];
  records: Rec[];
  budgets: Budget[];
  planned: Planned[];
  debts: Debt[];
  goals: Goal[];
  templates: Template[];
  settings: Settings;
}

export const COLLECTIONS = [
  'accounts', 'categories', 'labels', 'records', 'budgets', 'planned', 'debts', 'goals', 'templates',
] as const;
export type Col = (typeof COLLECTIONS)[number];

export const MISSING_CATEGORY_ID = 'cat_missing';

export const DEFAULT_SETTINGS: Settings = {
  baseCurrency: 'USD',
  theme: 'system',
  weekStart: 1,
  monthStartDay: 1,
  dateFormat: 'dd/MM/yyyy',
  rates: {},
  ratesUpdatedAt: null,
  onboarded: false,
};

export function emptyDB(): DB {
  return {
    accounts: [], categories: [], labels: [], records: [], budgets: [],
    planned: [], debts: [], goals: [], templates: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
