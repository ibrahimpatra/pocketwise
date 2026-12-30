'use client';

import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { balancesByAccount, totalBalance } from '@/lib/balances';
import { CURRENCIES } from '@/lib/currencies';
import { ACCOUNT_TYPES } from '@/lib/defaults';
import { todayStr } from '@/lib/dates';
import { evaluate } from '@/lib/calc';
import { uid } from '@/lib/id';
import { minorToInput, toMinor } from '@/lib/money';
import { Account, AccountType } from '@/lib/types';
import type { Nav } from '../App';
import { useToast } from '../toast';
import { Avatar, Button, Card, ColorPicker, Empty, EmojiPicker, Field, Input, Select, Sheet, Toggle, useConfirm } from '../ui';

export function AccountsScreen({ nav }: { nav: Nav }) {
  const { db } = useStore();
  const fmt = useFmt();
  const [edit, setEdit] = useState<Account | 'new' | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const balances = useMemo(() => balancesByAccount(db.accounts, db.records, todayStr()), [db.accounts, db.records]);
  const total = totalBalance(db.accounts, balances, fmt.base, db.settings.rates);
  const sorted = [...db.accounts].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const active = sorted.filter((a) => !a.archived);
  const archived = sorted.filter((a) => a.archived);

  const row = (a: Account) => (
    <li key={a.id}>
      <div className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5">
        <button type="button" onClick={() => nav.openRecords({ accountId: a.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar icon={a.icon} color={a.color} size={44} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{a.name}</span>
            <span className="block text-xs text-muted">{ACCOUNT_TYPES.find((t) => t.value === a.type)?.label} · {a.currency}</span>
          </span>
          <span className={`tabular font-bold ${(balances.get(a.id) ?? 0) < 0 ? 'text-expense' : ''}`}>{fmt.money(balances.get(a.id) ?? 0, a.currency)}</span>
        </button>
        <button type="button" aria-label={`Edit ${a.name}`} className="rounded-lg px-2 py-1 text-xs font-semibold text-primary" onClick={() => setEdit(a)}>Edit</button>
      </div>
    </li>
  );

  return (
    <div>
      <Card className="mb-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Total in {fmt.base}</p>
        <p className="tabular text-2xl font-bold">{fmt.money(total)}</p>
      </Card>
      {active.length === 0 && <Empty icon="👛" title="No accounts" hint="Add an account to start recording." />}
      <ul className="space-y-2">{active.map(row)}</ul>
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit('new')}><Plus size={18} /> Add account</Button>
      {archived.length > 0 && (
        <>
          <button className="mt-5 text-sm font-semibold text-muted" onClick={() => setShowArchived((s) => !s)}>{showArchived ? 'Hide' : 'Show'} archived ({archived.length})</button>
          {showArchived && <ul className="mt-2 space-y-2 opacity-70">{archived.map(row)}</ul>}
        </>
      )}
      <AccountEditor value={edit} onClose={() => setEdit(null)} count={db.accounts.length} />
    </div>
  );
}

function AccountEditor({ value, onClose, count }: { value: Account | 'new' | null; onClose: () => void; count: number }) {
  return (
    <Sheet open={!!value} onClose={onClose} title={value === 'new' ? 'New account' : 'Edit account'} tall>
      {value && <AccountForm key={value === 'new' ? 'new' : value.id} value={value} onClose={onClose} count={count} />}
    </Sheet>
  );
}

function AccountForm({ value, onClose, count }: { value: Account | 'new'; onClose: () => void; count: number }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const existing = value === 'new' ? null : value;
  const hasRecords = existing ? db.records.some((r) => r.accountId === existing.id || r.toAccountId === existing.id) : false;
  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<AccountType>(existing?.type ?? 'general');
  const [currency, setCurrency] = useState(existing?.currency ?? db.settings.baseCurrency);
  const [balance, setBalance] = useState(existing ? minorToInput(existing.initialBalance, existing.currency) : '0');
  const [color, setColor] = useState(existing?.color ?? '#4a5fc1');
  const [icon, setIcon] = useState(existing?.icon ?? '👛');
  const [includeInStats, setIncl] = useState(existing?.includeInStats ?? true);
  const [archived, setArchived] = useState(existing?.archived ?? false);
  const [limit, setLimit] = useState(existing?.creditLimit ? minorToInput(existing.creditLimit, existing.currency) : '');

  const save = () => {
    const v = evaluate(balance);
    if (v === null) return notify('Enter a valid balance.', 'error');
    const lim = limit.trim() ? evaluate(limit) : null;
    if (limit.trim() && (lim === null || lim < 0)) return notify('Enter a valid credit limit.', 'error');
    const a: Account = {
      id: existing?.id ?? uid(), name, type, currency, initialBalance: toMinor(v, currency), color, icon,
      includeInStats, archived, order: existing?.order ?? count,
      creditLimit: lim && lim > 0 ? toMinor(lim, currency) : undefined,
    };
    if (actions.saveAccount(a)) { notify('Account saved', 'success'); onClose(); }
  };

  const remove = async () => {
    if (!existing) return;
    const n = db.records.filter((r) => r.accountId === existing.id || r.toAccountId === existing.id).length;
    const ok = await confirm({
      title: `Delete "${existing.name}"?`,
      message: n ? `This also deletes ${n} record${n > 1 ? 's' : ''} in this account, including transfers to or from it. Consider archiving instead.` : 'This cannot be undone.',
      confirmLabel: 'Delete', danger: true,
    });
    if (ok && actions.deleteAccount(existing.id)) { notify('Account deleted'); onClose(); }
  };

  return (
    <div>
      <Field label="Name"><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Type">
        <Select value={type} onChange={(e) => { const t = e.target.value as AccountType; setType(t); if (!existing) setIcon(ACCOUNT_TYPES.find((x) => x.value === t)!.icon); }}>
          {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
        </Select>
      </Field>
      <Field label="Currency" hint={hasRecords ? 'Locked because this account already has records.' : undefined}>
        <Select value={currency} disabled={hasRecords} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}
        </Select>
      </Field>
      <Field label="Initial balance"><Input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} /></Field>
      {type === 'credit' && <Field label="Credit limit (optional)"><Input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} /></Field>}
      <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
      <Field label="Icon"><EmojiPicker value={icon} onChange={setIcon} /></Field>
      <Toggle checked={includeInStats} onChange={setIncl} label="Include in statistics" hint="Turn off for accounts that shouldn't affect reports and budgets." />
      {existing && <Toggle checked={archived} onChange={setArchived} label="Archive" hint="Hidden from pickers and the total balance." />}
      <div className="flex gap-2 pt-1">
        {existing && <Button variant="soft" onClick={remove}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
    </div>
  );
}
