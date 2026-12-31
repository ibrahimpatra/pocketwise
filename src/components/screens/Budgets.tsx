'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { budgetProgress } from '@/lib/budgets';
import { CURRENCIES } from '@/lib/currencies';
import { evaluate } from '@/lib/calc';
import { todayStr } from '@/lib/dates';
import { uid } from '@/lib/id';
import { minorToInput, toMinor } from '@/lib/money';
import { Budget, BudgetPeriod } from '@/lib/types';
import type { Nav } from '../App';
import { CategoryMultiSheet } from '../pickers';
import { useToast } from '../toast';
import { Button, Card, Chip, Empty, Field, Input, ProgressBar, Select, Sheet, useConfirm } from '../ui';

export function BudgetsScreen({ nav }: { nav: Nav }) {
  const { db, ctx } = useStore();
  const fmt = useFmt();
  const [edit, setEdit] = useState<Budget | 'new' | null>(null);
  const today = todayStr();
  const opts = { weekStart: db.settings.weekStart, monthStartDay: db.settings.monthStartDay };

  return (
    <div>
      {db.budgets.length === 0 && <Empty icon="target" title="No budgets yet" hint="Set a spending limit per category, label or account and track it live." />}
      <ul className="space-y-4">
        {db.budgets.map((b) => {
          const p = budgetProgress(b, db.records, ctx, today, opts);
          const color = p.over ? 'var(--expense)' : p.pct > 80 ? 'var(--warn)' : 'var(--income)';
          const cats = b.categoryIds.map((id) => ctx.categories.get(id)?.name).filter(Boolean);
          return (
            <li key={b.id}>
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-bold">{b.name}</p>
                    <p className="truncate text-caption text-muted">{b.period} · {cats.length ? cats.join(', ') : 'All expenses'}</p>
                  </div>
                  <button className="text-caption font-semibold text-primary" onClick={() => setEdit(b)}>Edit</button>
                </div>
                <div className="mb-2 mt-4 flex items-baseline justify-between">
                  <span className="tabular text-body font-bold" style={{ color }}>{fmt.money(p.spent, b.currency)}</span>
                  <span className="tabular text-caption text-muted">of {fmt.money(b.amount, b.currency)}</span>
                </div>
                <ProgressBar pct={p.pct} color={color} marker={p.elapsedPct} />
                <div className="mt-2 flex justify-between text-caption text-muted">
                  <span>{p.over ? `Over by ${fmt.money(-p.remaining, b.currency)}` : `${fmt.money(p.remaining, b.currency)} left`}</span>
                  <span>{p.daysLeft} day{p.daysLeft === 1 ? '' : 's'} left{p.dailyAllowed > 0 ? ` · ${fmt.money(p.dailyAllowed, b.currency)}/day` : ''}</span>
                </div>
                <button className="mt-2 text-caption font-semibold text-primary" onClick={() => nav.openRecords(b.categoryIds.length === 1 ? { categoryId: b.categoryIds[0] } : undefined)}>View records</button>
              </Card>
            </li>
          );
        })}
      </ul>
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit('new')}><Plus size={24} /> Add budget</Button>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New budget' : 'Edit budget'} tall>
        {edit && <BudgetForm key={edit === 'new' ? 'new' : edit.id} value={edit} onClose={() => setEdit(null)} />}
      </Sheet>
    </div>
  );
}

function BudgetForm({ value, onClose }: { value: Budget | 'new'; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const ex = value === 'new' ? null : value;
  const [name, setName] = useState(ex?.name ?? '');
  const [currency, setCurrency] = useState(ex?.currency ?? db.settings.baseCurrency);
  const [amount, setAmount] = useState(ex ? minorToInput(ex.amount, ex.currency) : '');
  const [period, setPeriod] = useState<BudgetPeriod>(ex?.period ?? 'monthly');
  const [from, setFrom] = useState(ex?.from ?? todayStr());
  const [to, setTo] = useState(ex?.to ?? todayStr());
  const [categoryIds, setCategoryIds] = useState<string[]>(ex?.categoryIds ?? []);
  const [labelIds, setLabelIds] = useState<string[]>(ex?.labelIds ?? []);
  const [accountIds, setAccountIds] = useState<string[]>(ex?.accountIds ?? []);
  const [catOpen, setCatOpen] = useState(false);
  const toggle = (arr: string[], v: string, set: (a: string[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const save = () => {
    const v = evaluate(amount);
    if (v === null || v <= 0) return notify('Enter a budget amount greater than zero.', 'error');
    const b: Budget = {
      id: ex?.id ?? uid(), name: name.trim() || (categoryIds.length === 1 ? db.categories.find((c) => c.id === categoryIds[0])?.name ?? 'Budget' : 'Budget'),
      amount: toMinor(v, currency), currency, period, categoryIds, labelIds, accountIds,
      ...(period === 'custom' ? { from, to } : {}),
    };
    if (actions.saveBudget(b)) { notify('Budget saved', 'success'); onClose(); }
  };

  return (
    <div>
      <Field label="Name"><Input value={name} maxLength={40} placeholder="e.g. Groceries" onChange={(e) => setName(e.target.value)} /></Field>
      <div className="grid grid-cols-[1fr_auto] gap-4">
        <Field label="Limit"><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
        <Field label="Currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code}>{c.code}</option>)}</Select></Field>
      </div>
      <Field label="Period">
        <Select value={period} onChange={(e) => setPeriod(e.target.value as BudgetPeriod)}>
          <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option><option value="custom">Custom dates</option>
        </Select>
      </Field>
      {period === 'custom' && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      )}
      <Field label="Categories" hint="Empty = all expenses. A parent includes its subcategories.">
        <Button variant="outline" className="w-full" onClick={() => setCatOpen(true)}>{categoryIds.length ? `${categoryIds.length} selected` : 'All categories'}</Button>
      </Field>
      {db.labels.length > 0 && <Field label="Only records with labels"><div className="flex flex-wrap gap-2">{db.labels.map((l) => <Chip key={l.id} active={labelIds.includes(l.id)} onClick={() => toggle(labelIds, l.id, setLabelIds)}>{l.name}</Chip>)}</div></Field>}
      <Field label="Only these accounts" hint="None selected = all accounts.">
        <div className="flex flex-wrap gap-2">{db.accounts.map((a) => <Chip key={a.id} active={accountIds.includes(a.id)} onClick={() => toggle(accountIds, a.id, setAccountIds)}>{a.icon} {a.name}</Chip>)}</div>
      </Field>
      <div className="flex gap-2 pt-2">
        {ex && <Button variant="soft" onClick={async () => { if (await confirm({ title: 'Delete budget?', confirmLabel: 'Delete', danger: true }) && actions.deleteBudget(ex.id)) { notify('Budget deleted'); onClose(); } }}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
      <CategoryMultiSheet open={catOpen} onClose={() => setCatOpen(false)} kind="expense" values={categoryIds} onChange={setCategoryIds} />
    </div>
  );
}
