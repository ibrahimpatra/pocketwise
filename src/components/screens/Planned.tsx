'use client';

import { useMemo, useState } from 'react';
import { Check, Plus, SkipForward } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { evaluate } from '@/lib/calc';
import { PAYMENT_TYPES } from '@/lib/defaults';
import { todayStr } from '@/lib/dates';
import { uid } from '@/lib/id';
import { minorToInput, toMinor } from '@/lib/money';
import { allPending, describeRepeat, nextPending } from '@/lib/planned';
import { PaymentType, Planned, RecType, RepeatUnit } from '@/lib/types';
import type { Nav } from '../App';
import { AccountField, CategoryField, LabelField } from '../pickers';
import { useToast } from '../toast';
import { Button, Card, Empty, Field, Input, SectionTitle, Segmented, Select, Sheet, useConfirm } from '../ui';

export function PlannedScreen({ nav }: { nav: Nav }) {
  void nav;
  const { db, ctx, actions } = useStore();
  const fmt = useFmt();
  const { notify } = useToast();
  const [edit, setEdit] = useState<Planned | 'new' | null>(null);
  const today = todayStr();
  const pending = useMemo(() => allPending(db.planned, today, 30), [db.planned, today]);

  return (
    <div>
      <SectionTitle>Upcoming (30 days)</SectionTitle>
      {pending.length === 0 ? <Empty icon="flag" title="Nothing due" hint="Add rent, subscriptions, salary or any repeating payment." /> : (
        <ul className="space-y-2">
          {pending.map((x) => {
            const cur = ctx.accounts.get(x.planned.accountId)?.currency;
            const sign = x.planned.type === 'expense' ? -1 : 1;
            return (
              <li key={x.planned.id + x.date}>
                <Card>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{x.planned.name}</p>
                      <p className={`text-caption ${x.status === 'overdue' ? 'font-semibold text-expense' : 'text-muted'}`}>{x.status === 'overdue' ? 'Overdue · ' : x.status === 'due' ? 'Today · ' : ''}{fmt.date(x.date)}</p>
                    </div>
                    <span className={`tabular font-bold ${x.planned.type === 'income' ? 'text-income' : x.planned.type === 'expense' ? 'text-expense' : ''}`}>{fmt.money(sign * x.planned.amount, cur)}</span>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" className="flex-1" onClick={() => actions.confirmOccurrence(x.planned.id, x.date) && notify('Recorded', 'success')}><Check size={16} /> Confirm</Button>
                    <Button size="sm" variant="soft" className="flex-1" onClick={() => actions.skipOccurrence(x.planned.id, x.date)}><SkipForward size={16} /> Skip</Button>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <SectionTitle>All planned payments</SectionTitle>
      <Card className="divide-y divide-line p-0">
        {db.planned.length === 0 && <p className="p-4 text-center text-caption text-muted">None yet.</p>}
        {db.planned.map((p) => {
          const next = nextPending(p, today);
          return (
            <button key={p.id} type="button" onClick={() => setEdit(p)} className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left">
              <span className="min-w-0"><span className="block truncate font-semibold">{p.name}</span><span className="block text-caption text-muted">{describeRepeat(p)} · {next ? `next ${fmt.date(next)}` : 'finished'}</span></span>
              <span className="tabular font-bold">{fmt.money(p.amount, ctx.accounts.get(p.accountId)?.currency)}</span>
            </button>
          );
        })}
      </Card>
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit('new')} disabled={db.accounts.length === 0}><Plus size={24} /> Add planned payment</Button>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New planned payment' : 'Edit planned payment'} tall>
        {edit && <PlannedForm key={edit === 'new' ? 'new' : edit.id} value={edit} onClose={() => setEdit(null)} />}
      </Sheet>
    </div>
  );
}

function PlannedForm({ value, onClose }: { value: Planned | 'new'; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const ex = value === 'new' ? null : value;
  const firstAcc = db.accounts.find((a) => !a.archived);
  const [type, setType] = useState<RecType>(ex?.type ?? 'expense');
  const [name, setName] = useState(ex?.name ?? '');
  const [accountId, setAccountId] = useState(ex?.accountId ?? firstAcc?.id ?? '');
  const [toAccountId, setToAccountId] = useState(ex?.toAccountId ?? '');
  const acc = db.accounts.find((a) => a.id === accountId);
  const toAcc = db.accounts.find((a) => a.id === toAccountId);
  const [amount, setAmount] = useState(ex && acc ? minorToInput(ex.amount, acc.currency) : '');
  const [categoryId, setCategoryId] = useState<string | null>(ex?.categoryId ?? null);
  const [labelIds, setLabelIds] = useState<string[]>(ex?.labelIds ?? []);
  const [payee, setPayee] = useState(ex?.payee ?? '');
  const [note, setNote] = useState(ex?.note ?? '');
  const [paymentType, setPaymentType] = useState<PaymentType>(ex?.paymentType ?? 'other');
  const [startDate, setStartDate] = useState(ex?.startDate ?? todayStr());
  const [unit, setUnit] = useState<RepeatUnit>(ex?.repeat.unit ?? 'month');
  const [every, setEvery] = useState(String(ex?.repeat.every ?? 1));
  const [endMode, setEndMode] = useState<'never' | 'date' | 'count'>(ex?.endDate ? 'date' : ex?.count ? 'count' : 'never');
  const [endDate, setEndDate] = useState(ex?.endDate ?? '');
  const [count, setCount] = useState(String(ex?.count ?? 12));

  const save = () => {
    const v = evaluate(amount);
    if (!acc || v === null || v <= 0) return notify('Enter an amount greater than zero.', 'error');
    const amt = toMinor(v, acc.currency);
    const n = Math.floor(Number(every));
    const c = Math.floor(Number(count));
    if (unit !== 'none' && (!Number.isFinite(n) || n < 1)) return notify('Repeat interval must be at least 1.', 'error');
    if (unit !== 'none' && endMode === 'date' && !endDate) return notify('Choose an end date.', 'error');
    if (unit !== 'none' && endMode === 'count' && (!Number.isFinite(c) || c < 1)) return notify('Number of payments must be at least 1.', 'error');
    const p: Planned = {
      id: ex?.id ?? uid(), name, type, accountId, toAccountId: type === 'transfer' ? toAccountId || undefined : undefined,
      amount: amt,
      toAmount: type === 'transfer' && acc && toAcc && acc.currency !== toAcc.currency ? undefined : type === 'transfer' ? amt : undefined,
      categoryId: type === 'transfer' ? null : categoryId, labelIds, payee, note, paymentType, startDate,
      repeat: { unit, every: unit === 'none' ? 1 : n },
      endDate: unit !== 'none' && endMode === 'date' ? endDate : undefined,
      count: unit !== 'none' && endMode === 'count' ? c : undefined,
      confirmed: ex?.confirmed ?? [], skipped: ex?.skipped ?? [],
    };
    if (actions.savePlanned(p)) { notify('Saved', 'success'); onClose(); }
  };

  return (
    <div>
      <Segmented className="mb-4" value={type} onChange={setType} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }]} />
      <Field label="Name"><Input value={name} maxLength={40} placeholder="e.g. Rent" onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Amount"><Input inputMode="decimal" value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label={type === 'transfer' ? 'From account' : 'Account'}><AccountField value={accountId} onChange={(a) => setAccountId(a.id)} /></Field>
      {type === 'transfer'
        ? <Field label="To account"><AccountField value={toAccountId} excludeId={accountId} onChange={(a) => setToAccountId(a.id)} /></Field>
        : <Field label="Category"><CategoryField kind={type === 'income' ? 'income' : 'expense'} value={categoryId} onChange={(c) => setCategoryId(c.id)} placeholder="Missing category" /></Field>}
      <Field label="First date"><Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Repeat"><Select value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)}><option value="none">Never</option><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option><option value="year">Yearly</option></Select></Field>
        {unit !== 'none' && <Field label="Every"><Input inputMode="numeric" value={every} onChange={(e) => setEvery(e.target.value)} /></Field>}
      </div>
      {unit !== 'none' && (
        <>
          <Field label="Ends"><Select value={endMode} onChange={(e) => setEndMode(e.target.value as typeof endMode)}><option value="never">Never</option><option value="date">On a date</option><option value="count">After a number of payments</option></Select></Field>
          {endMode === 'date' && <Field label="End date"><Input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} /></Field>}
          {endMode === 'count' && <Field label="Number of payments"><Input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></Field>}
        </>
      )}
      {type !== 'transfer' && <Field label="Payee"><Input value={payee} maxLength={80} onChange={(e) => setPayee(e.target.value)} /></Field>}
      <Field label="Note"><Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></Field>
      <Field label="Labels"><LabelField values={labelIds} onChange={setLabelIds} /></Field>
      <Field label="Payment type"><Select value={paymentType} onChange={(e) => setPaymentType(e.target.value as PaymentType)}>{PAYMENT_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></Field>
      <div className="flex gap-2 pt-2">
        {ex && <Button variant="soft" onClick={async () => { if (await confirm({ title: 'Delete planned payment?', message: 'Records already created from it are kept.', confirmLabel: 'Delete', danger: true }) && actions.deletePlanned(ex.id)) { notify('Deleted'); onClose(); } }}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
    </div>
  );
}
