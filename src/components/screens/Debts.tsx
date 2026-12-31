'use client';

import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { evaluate } from '@/lib/calc';
import { CURRENCIES } from '@/lib/currencies';
import { convertMinor } from '@/lib/convert';
import { nowLocal, todayStr } from '@/lib/dates';
import { uid } from '@/lib/id';
import { minorToInput, toMinor } from '@/lib/money';
import { Debt } from '@/lib/types';
import { AccountField } from '../pickers';
import { useToast } from '../toast';
import { Button, Card, Empty, Field, Input, ProgressBar, SectionTitle, Segmented, Select, Sheet, useConfirm } from '../ui';

const paid = (d: Debt) => d.payments.reduce((s, p) => s + p.amount, 0);

export function DebtsScreen() {
  const { db } = useStore();
  const fmt = useFmt();
  const [edit, setEdit] = useState<Debt | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const debt = db.debts.find((d) => d.id === open) ?? null;
  const rates = db.settings.rates;

  const open_ = db.debts.filter((d) => paid(d) < d.amount);
  const done = db.debts.filter((d) => paid(d) >= d.amount);
  const sum = (dir: Debt['direction']) => open_.filter((d) => d.direction === dir).reduce((s, d) => s + convertMinor(d.amount - paid(d), d.currency, fmt.base, rates), 0);

  const row = (d: Debt) => {
    const p = paid(d);
    return (
      <li key={d.id}>
        <button type="button" onClick={() => setOpen(d.id)} className="w-full text-left">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0"><p className="truncate font-bold">{d.person}</p><p className="text-caption text-muted">{d.direction === 'owe' ? 'You owe' : 'Owes you'}{d.dueDate ? ` · due ${fmt.date(d.dueDate)}` : ''}</p></div>
              <span className={`tabular font-bold ${d.direction === 'owe' ? 'text-expense' : 'text-income'}`}>{fmt.money(d.amount - p, d.currency)}</span>
            </div>
            {p > 0 && <div className="mt-4"><ProgressBar pct={(p / d.amount) * 100} color={d.direction === 'owe' ? 'var(--expense)' : 'var(--income)'} /><p className="mt-2 text-caption text-muted">{fmt.money(p, d.currency)} of {fmt.money(d.amount, d.currency)} paid</p></div>}
          </Card>
        </button>
      </li>
    );
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-4">
        <Card><p className="text-caption font-semibold text-muted">You owe</p><p className="tabular font-bold text-expense">{fmt.money(sum('owe'))}</p></Card>
        <Card><p className="text-caption font-semibold text-muted">Owed to you</p><p className="tabular font-bold text-income">{fmt.money(sum('owed'))}</p></Card>
      </div>
      {db.debts.length === 0 && <Empty icon="handshake" title="No debts" hint="Track money you lent or borrowed, with partial repayments." />}
      <ul className="mt-4 space-y-4">{open_.map(row)}</ul>
      {done.length > 0 && (<><SectionTitle>Settled</SectionTitle><ul className="space-y-4 opacity-70">{done.map(row)}</ul></>)}
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit('new')}><Plus size={24} /> Add debt</Button>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New debt' : 'Edit debt'} tall>
        {edit && <DebtForm key={edit === 'new' ? 'new' : edit.id} value={edit} onClose={() => setEdit(null)} />}
      </Sheet>
      <Sheet open={!!debt} onClose={() => setOpen(null)} title={debt?.person ?? ''} tall>
        {debt && <DebtDetail debt={debt} onEdit={() => { setOpen(null); setEdit(debt); }} />}
      </Sheet>
    </div>
  );
}

function DebtDetail({ debt, onEdit }: { debt: Debt; onEdit: () => void }) {
  const { actions } = useStore();
  const fmt = useFmt();
  const { notify } = useToast();
  const left = debt.amount - paid(debt);
  const [amount, setAmount] = useState(left > 0 ? minorToInput(left, debt.currency) : '');
  const [note, setNote] = useState('');
  const [accountId, setAccountId] = useState('');

  const submit = () => {
    const v = evaluate(amount);
    if (v === null || v <= 0) return notify('Enter an amount greater than zero.', 'error');
    if (actions.addDebtPayment(debt.id, { amount: toMinor(v, debt.currency), date: todayStr(), note, accountId: accountId || undefined })) {
      setNote(''); setAmount(''); notify('Payment added', 'success');
    }
  };

  return (
    <div>
      <Card className="mb-4 text-center">
        <p className="text-caption font-semibold uppercase text-muted">Remaining</p>
        <p className={`tabular text-title font-bold ${debt.direction === 'owe' ? 'text-expense' : 'text-income'}`}>{fmt.money(left, debt.currency)}</p>
        <p className="tabular text-caption text-muted">of {fmt.money(debt.amount, debt.currency)}</p>
        {debt.note && <p className="mt-2 text-body">{debt.note}</p>}
      </Card>
      {left > 0 ? (
        <>
          <Field label={debt.direction === 'owe' ? 'Repayment amount' : 'Amount received'}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Note"><Input value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} /></Field>
          <Field label="Also record in an account (optional)" hint="Creates a matching expense or income record.">
            <AccountField value={accountId} placeholder="Don't record" onChange={(a) => setAccountId(a.id)} />
            {accountId && <button className="mt-2 text-caption font-semibold text-primary" onClick={() => setAccountId('')}>Clear account</button>}
          </Field>
          <Button className="w-full" onClick={submit}>Add payment</Button>
        </>
      ) : <p className="flex items-center justify-center gap-2 rounded-2xl bg-income/10 p-4 text-body font-semibold text-income"><Check size={16} /> Settled</p>}
      <h3 className="mb-2 mt-6 text-caption font-bold uppercase tracking-wide text-muted">Payments</h3>
      <Card className="divide-y divide-line p-0">
        {debt.payments.length === 0 && <p className="p-4 text-center text-caption text-muted">No payments yet.</p>}
        {debt.payments.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-2 px-4 py-4">
            <span><span className="tabular block font-bold">{fmt.money(p.amount, debt.currency)}</span><span className="text-caption text-muted">{fmt.date(p.date)}{p.note ? ` · ${p.note}` : ''}</span></span>
            <button aria-label="Remove payment" className="p-2 text-muted" onClick={() => actions.removeDebtPayment(debt.id, p.id)}><Trash2 size={16} /></button>
          </div>
        ))}
      </Card>
      <Button variant="outline" className="mt-4 w-full" onClick={onEdit}>Edit debt</Button>
    </div>
  );
}

function DebtForm({ value, onClose }: { value: Debt | 'new'; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const ex = value === 'new' ? null : value;
  const [direction, setDirection] = useState<Debt['direction']>(ex?.direction ?? 'owe');
  const [person, setPerson] = useState(ex?.person ?? '');
  const [currency, setCurrency] = useState(ex?.currency ?? db.settings.baseCurrency);
  const [amount, setAmount] = useState(ex ? minorToInput(ex.amount, ex.currency) : '');
  const [dueDate, setDueDate] = useState(ex?.dueDate ?? '');
  const [note, setNote] = useState(ex?.note ?? '');
  const locked = (ex?.payments.length ?? 0) > 0;

  const save = () => {
    const v = evaluate(amount);
    if (v === null || v <= 0) return notify('Enter an amount greater than zero.', 'error');
    const minor = toMinor(v, currency);
    if (ex && minor < paid(ex)) return notify('Amount cannot be lower than what is already paid.', 'error');
    const d: Debt = { id: ex?.id ?? uid(), person, direction, amount: minor, currency, dueDate: dueDate || undefined, note, createdAt: ex?.createdAt ?? nowLocal(), payments: ex?.payments ?? [] };
    if (actions.saveDebt(d)) { notify('Saved', 'success'); onClose(); }
  };

  return (
    <div>
      <Segmented className="mb-4" value={direction} onChange={setDirection} options={[{ value: 'owe', label: 'I owe' }, { value: 'owed', label: 'Owed to me' }]} />
      <Field label="Person"><Input value={person} maxLength={60} onChange={(e) => setPerson(e.target.value)} /></Field>
      <div className="grid grid-cols-[1fr_auto] gap-4">
        <Field label="Amount"><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
        <Field label="Currency"><Select value={currency} disabled={locked} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code}>{c.code}</option>)}</Select></Field>
      </div>
      <Field label="Due date (optional)"><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
      <Field label="Note"><Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="flex gap-2">
        {ex && <Button variant="soft" onClick={async () => { if (await confirm({ title: 'Delete debt?', message: 'Records created from payments are kept.', confirmLabel: 'Delete', danger: true }) && actions.deleteDebt(ex.id)) { notify('Deleted'); onClose(); } }}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
    </div>
  );
}
