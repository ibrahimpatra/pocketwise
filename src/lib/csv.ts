import { format } from 'date-fns';
import { decimals, minorToInput, toMinor } from './money';
import { uid } from './id';
import { nowLocal } from './dates';
import {
  Account, Category, DB, Label, MISSING_CATEGORY_ID, PaymentType, Rec, RecState, RecType,
} from './types';

export function serializeCSV(rows: string[][], delimiter = ','): string {
  const esc = (v: string) => (v.includes(delimiter) || /["\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map(esc).join(delimiter)).join('\r\n');
}

export function parseCSV(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export const CSV_HEADER = [
  'date', 'type', 'account', 'amount', 'currency', 'category', 'payee', 'note', 'labels',
  'payment_type', 'state', 'transfer_to_account', 'transfer_amount',
];

function categoryPath(id: string | null, cats: Map<string, Category>): string {
  const c = cats.get(id ?? '');
  if (!c) return '';
  const p = c.parentId ? cats.get(c.parentId) : undefined;
  return p ? `${p.name} > ${c.name}` : c.name;
}

export function recordsToCSV(db: Pick<DB, 'records' | 'accounts' | 'categories' | 'labels'>): string {
  const accounts = new Map(db.accounts.map((a) => [a.id, a]));
  const cats = new Map(db.categories.map((c) => [c.id, c]));
  const labels = new Map(db.labels.map((l) => [l.id, l]));
  const rows: string[][] = [CSV_HEADER];
  const sorted = [...db.records].sort((a, b) => a.date.localeCompare(b.date));
  for (const r of sorted) {
    const acc = accounts.get(r.accountId);
    const cur = acc?.currency ?? 'USD';
    const to = r.toAccountId ? accounts.get(r.toAccountId) : undefined;
    rows.push([
      r.date, r.type, acc?.name ?? '', minorToInput(r.amount, cur), cur,
      r.type === 'transfer' ? '' : categoryPath(r.categoryId, cats),
      r.payee, r.note, r.labelIds.map((l) => labels.get(l)?.name ?? '').filter(Boolean).join('|'),
      r.paymentType, r.state, to?.name ?? '', to ? minorToInput(r.toAmount ?? r.amount, to.currency) : '',
    ]);
  }
  return serializeCSV(rows);
}

export interface ImportPlan {
  records: Rec[];
  newAccounts: Account[];
  newLabels: Label[];
  errors: string[];
}

const PAYMENT: PaymentType[] = ['cash', 'debit_card', 'credit_card', 'transfer', 'voucher', 'mobile', 'web', 'other'];
const STATES: RecState[] = ['reconciled', 'cleared', 'uncleared'];

function parseAmount(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0]/g, '').replace(/[^\d.,\-+]/g, '');
  if (!s || s === '-' || s === '+') return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    // the later separator is the decimal one
    s = lastDot > lastComma ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (lastComma >= 0) {
    s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseDateTime(raw: string): string | null {
  const s = raw.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (m) {
    if (!m[8]) return `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? '12'}:${m[5] ?? '00'}:${m[6] ?? '00'}`;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : format(d, "yyyy-MM-dd'T'HH:mm:ss");
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : format(d, "yyyy-MM-dd'T'HH:mm:ss");
}

/**
 * Turn CSV text into records. Accounts and labels that don't exist yet are created (as planned objects,
 * nothing is written here). Own exports and loosely similar files (signed amount, "Expenses"/"Income" types)
 * are both understood. Use "." as the decimal separator for 3-decimal currencies.
 */
export function csvToImportPlan(
  text: string, db: Pick<DB, 'accounts' | 'categories' | 'labels'>, baseCurrency: string,
): ImportPlan {
  const rows = parseCSV(text);
  const plan: ImportPlan = { records: [], newAccounts: [], newLabels: [], errors: [] };
  if (rows.length < 2) { plan.errors.push('The file has no data rows.'); return plan; }
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iDate = col('date'), iType = col('type'), iAcc = col('account'), iAmt = col('amount');
  const iCur = col('currency'), iCat = col('category'), iPayee = col('payee'), iNote = col('note');
  const iLabels = col('labels', 'label'), iPay = col('payment_type'), iState = col('state');
  const iToAcc = col('transfer_to_account'), iToAmt = col('transfer_amount');
  if (iDate < 0 || iAmt < 0 || iAcc < 0) {
    plan.errors.push('Missing required columns. Need at least: date, account, amount.');
    return plan;
  }

  const accounts = new Map(db.accounts.map((a) => [a.name.trim().toLowerCase(), a]));
  const labels = new Map(db.labels.map((l) => [l.name.trim().toLowerCase(), l]));
  const byName = new Map<string, Category>();
  for (const c of db.categories) if (!byName.has(c.name.toLowerCase())) byName.set(c.name.toLowerCase(), c);
  const byPath = new Map<string, Category>();
  const catById = new Map(db.categories.map((c) => [c.id, c]));
  for (const c of db.categories) {
    const p = c.parentId ? catById.get(c.parentId) : undefined;
    byPath.set((p ? `${p.name} > ${c.name}` : c.name).toLowerCase(), c);
  }
  let accOrder = db.accounts.length;

  const ensureAccount = (name: string, currency: string): Account => {
    const key = name.trim().toLowerCase();
    let a = accounts.get(key);
    if (!a) {
      a = {
        id: uid(), name: name.trim(), type: 'general', currency, initialBalance: 0, color: '#4a5fc1',
        icon: 'wallet', includeInStats: true, archived: false, order: accOrder++,
      };
      accounts.set(key, a);
      plan.newAccounts.push(a);
    }
    return a;
  };
  const ensureLabel = (name: string): Label => {
    const key = name.trim().toLowerCase();
    let l = labels.get(key);
    if (!l) {
      l = { id: uid(), name: name.trim(), color: '#6b7a8f' };
      labels.set(key, l);
      plan.newLabels.push(l);
    }
    return l;
  };

  for (let line = 1; line < rows.length; line++) {
    const row = rows[line];
    const get = (i: number) => (i >= 0 ? (row[i] ?? '').trim() : '');
    const fail = (msg: string) => plan.errors.push(`Row ${line + 1}: ${msg}`);
    const date = parseDateTime(get(iDate));
    if (!date) { fail(`invalid date "${get(iDate)}"`); continue; }
    const amountMajor = parseAmount(get(iAmt));
    if (amountMajor === null || amountMajor === 0) { fail(`invalid amount "${get(iAmt)}"`); continue; }
    const accName = get(iAcc);
    if (!accName) { fail('missing account'); continue; }

    const rawType = get(iType).toLowerCase();
    let type: RecType;
    if (/transfer/.test(rawType) || get(iToAcc)) type = 'transfer';
    else if (/income|inflow|credit/.test(rawType)) type = 'income';
    else if (/expense|outflow|debit/.test(rawType)) type = 'expense';
    else type = amountMajor < 0 ? 'expense' : 'income';

    const existing = accounts.get(accName.toLowerCase());
    const currency = (get(iCur) || existing?.currency || baseCurrency).toUpperCase();
    const acc = ensureAccount(accName, currency);
    const amount = toMinor(Math.abs(amountMajor), acc.currency);
    if (amount <= 0) { fail('amount rounds to zero'); continue; }

    const rec: Rec = {
      id: uid(), type, accountId: acc.id, amount, categoryId: null, labelIds: [], date,
      note: get(iNote), payee: get(iPayee),
      paymentType: (PAYMENT as string[]).includes(get(iPay)) ? (get(iPay) as PaymentType) : 'other',
      state: (STATES as string[]).includes(get(iState)) ? (get(iState) as RecState) : 'cleared',
    };
    if (type === 'transfer') {
      const toName = get(iToAcc);
      if (!toName) { fail('transfer without destination account'); continue; }
      const to = ensureAccount(toName, acc.currency);
      if (to.id === acc.id) { fail('transfer to the same account'); continue; }
      rec.toAccountId = to.id;
      const toMajor = parseAmount(get(iToAmt));
      rec.toAmount = toMajor && toMajor !== 0 ? toMinor(Math.abs(toMajor), to.currency) : amount;
    } else {
      const catRaw = get(iCat).toLowerCase();
      const cat = byPath.get(catRaw) ?? byName.get(catRaw) ?? byName.get(catRaw.split('>').pop()!.trim());
      rec.categoryId = cat?.id ?? MISSING_CATEGORY_ID;
    }
    const lab = get(iLabels);
    if (lab) rec.labelIds = lab.split(/[|]/).map((s) => s.trim()).filter(Boolean).map((n) => ensureLabel(n).id);
    plan.records.push(rec);
  }
  return plan;
}

export const exportFileStamp = () => nowLocal().slice(0, 10);
export { decimals };
