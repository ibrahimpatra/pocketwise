'use client';

import { useState } from 'react';
import { Minus, Plus, Trash2, Trophy } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { evaluate } from '@/lib/calc';
import { CURRENCIES } from '@/lib/currencies';
import { monthsBetween, todayStr } from '@/lib/dates';
import { uid } from '@/lib/id';
import { minorToInput, toMinor } from '@/lib/money';
import { Goal } from '@/lib/types';
import { AccountField } from '../pickers';
import { useToast } from '../toast';
import { Avatar, Button, Card, ColorPicker, Empty, IconPicker, Field, Input, ProgressBar, Select, Sheet, useConfirm } from '../ui';

const saved = (g: Goal) => g.contributions.reduce((s, c) => s + c.amount, 0);

export function GoalsScreen() {
  const { db } = useStore();
  const fmt = useFmt();
  const [edit, setEdit] = useState<Goal | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const goal = db.goals.find((g) => g.id === open) ?? null;
  const today = todayStr();

  return (
    <div>
      {db.goals.length === 0 && <Empty icon="target" title="No goals yet" hint="Save towards a trip, a gadget or an emergency fund." />}
      <ul className="space-y-4">
        {db.goals.map((g) => {
          const s = saved(g);
          const pct = g.target > 0 ? (s / g.target) * 100 : 0;
          const left = g.target - s;
          const perMonth = g.deadline && g.deadline > today && left > 0 ? Math.ceil(left / monthsBetween(today, g.deadline)) : 0;
          return (
            <li key={g.id}>
              <button type="button" onClick={() => setOpen(g.id)} className="w-full text-left">
                <Card>
                  <div className="flex items-center gap-4">
                    <Avatar icon={g.icon} color={g.color} size={48} />
                    <div className="min-w-0 flex-1"><p className="truncate font-bold">{g.name}</p><p className="text-caption text-muted">{g.deadline ? `By ${fmt.date(g.deadline)}` : 'No deadline'}</p></div>
                    <span className="tabular text-body font-bold">{Math.floor(pct)}%</span>
                  </div>
                  <div className="my-4"><ProgressBar pct={pct} color={g.color} /></div>
                  <div className="flex justify-between text-caption"><span className="tabular font-semibold">{fmt.money(s, g.currency)}</span><span className="tabular text-muted">of {fmt.money(g.target, g.currency)}</span></div>
                  {perMonth > 0 && <p className="mt-2 text-caption text-muted">Save {fmt.money(perMonth, g.currency)} / month to reach it on time.</p>}
                  {left <= 0 && <p className="mt-2 flex items-center gap-2 text-caption font-semibold text-income"><Trophy size={16} /> Goal reached</p>}
                </Card>
              </button>
            </li>
          );
        })}
      </ul>
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit('new')}><Plus size={24} /> Add goal</Button>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New goal' : 'Edit goal'} tall>
        {edit && <GoalForm key={edit === 'new' ? 'new' : edit.id} value={edit} onClose={() => setEdit(null)} />}
      </Sheet>
      <Sheet open={!!goal} onClose={() => setOpen(null)} title={goal?.name ?? ''} tall>
        {goal && <GoalDetail goal={goal} onEdit={() => { setOpen(null); setEdit(goal); }} />}
      </Sheet>
    </div>
  );
}

function GoalDetail({ goal, onEdit }: { goal: Goal; onEdit: () => void }) {
  const { actions } = useStore();
  const fmt = useFmt();
  const { notify } = useToast();
  const [mode, setMode] = useState<'add' | 'withdraw'>('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [accountId, setAccountId] = useState('');
  const s = saved(goal);

  const submit = () => {
    const v = evaluate(amount);
    if (v === null || v <= 0) return notify('Enter an amount greater than zero.', 'error');
    const minor = toMinor(v, goal.currency);
    if (actions.addContribution(goal.id, { amount: mode === 'add' ? minor : -minor, date: todayStr(), note, accountId: accountId || undefined })) {
      setAmount(''); setNote(''); notify(mode === 'add' ? 'Saved' : 'Withdrawn', 'success');
    }
  };

  return (
    <div>
      <Card className="mb-4 text-center">
        <p className="text-caption font-semibold uppercase text-muted">Saved</p>
        <p className="tabular text-title font-bold">{fmt.money(s, goal.currency)}</p>
        <p className="tabular text-caption text-muted">of {fmt.money(goal.target, goal.currency)}</p>
      </Card>
      <div className="mb-4 flex gap-2">
        <Button variant={mode === 'add' ? 'primary' : 'soft'} className="flex-1" onClick={() => setMode('add')}><Plus size={16} /> Add</Button>
        <Button variant={mode === 'withdraw' ? 'primary' : 'soft'} className="flex-1" onClick={() => setMode('withdraw')}><Minus size={16} /> Withdraw</Button>
      </div>
      <Field label={`Amount (${goal.currency})`}><Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></Field>
      <Field label="Note"><Input value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} /></Field>
      <Field label="Also record in an account (optional)" hint={mode === 'add' ? 'Creates a savings expense in that account.' : 'Creates an income in that account.'}>
        <AccountField value={accountId} placeholder="Don't record" onChange={(a) => setAccountId(a.id)} />
        {accountId && <button className="mt-2 text-caption font-semibold text-primary" onClick={() => setAccountId('')}>Clear account</button>}
      </Field>
      <Button className="w-full" onClick={submit}>{mode === 'add' ? 'Add to goal' : 'Withdraw from goal'}</Button>

      <h3 className="mb-2 mt-6 text-caption font-bold uppercase tracking-wide text-muted">History</h3>
      <Card className="divide-y divide-line p-0">
        {goal.contributions.length === 0 && <p className="p-4 text-center text-caption text-muted">No contributions yet.</p>}
        {[...goal.contributions].reverse().map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 px-4 py-4">
            <span className="min-w-0"><span className={`tabular block font-bold ${c.amount > 0 ? 'text-income' : 'text-expense'}`}>{fmt.money(c.amount, goal.currency, { signed: true })}</span><span className="block truncate text-caption text-muted">{fmt.date(c.date)}{c.note ? ` · ${c.note}` : ''}</span></span>
            <button aria-label="Remove contribution" className="p-2 text-muted" onClick={() => actions.removeContribution(goal.id, c.id)}><Trash2 size={16} /></button>
          </div>
        ))}
      </Card>
      <Button variant="outline" className="mt-4 w-full" onClick={onEdit}>Edit goal</Button>
    </div>
  );
}

function GoalForm({ value, onClose }: { value: Goal | 'new'; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const ex = value === 'new' ? null : value;
  const hasMoney = (ex?.contributions.length ?? 0) > 0;
  const [name, setName] = useState(ex?.name ?? '');
  const [currency, setCurrency] = useState(ex?.currency ?? db.settings.baseCurrency);
  const [target, setTarget] = useState(ex ? minorToInput(ex.target, ex.currency) : '');
  const [deadline, setDeadline] = useState(ex?.deadline ?? '');
  const [color, setColor] = useState(ex?.color ?? '#2e9d6a');
  const [icon, setIcon] = useState(ex?.icon ?? 'target');

  const save = () => {
    const v = evaluate(target);
    if (v === null || v <= 0) return notify('Enter a target greater than zero.', 'error');
    const g: Goal = { id: ex?.id ?? uid(), name, currency, target: toMinor(v, currency), deadline: deadline || undefined, color, icon, contributions: ex?.contributions ?? [] };
    if (actions.saveGoal(g)) { notify('Goal saved', 'success'); onClose(); }
  };

  return (
    <div>
      <Field label="Name"><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="grid grid-cols-[1fr_auto] gap-4">
        <Field label="Target"><Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="0" /></Field>
        <Field label="Currency"><Select value={currency} disabled={hasMoney} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code}>{c.code}</option>)}</Select></Field>
      </div>
      <Field label="Deadline (optional)"><Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
      <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
      <Field label="Icon"><IconPicker value={icon} onChange={setIcon} color={color} /></Field>
      <div className="flex gap-2">
        {ex && <Button variant="soft" onClick={async () => { if (await confirm({ title: `Delete "${ex.name}"?`, message: 'Records created from contributions are kept.', confirmLabel: 'Delete', danger: true }) && actions.deleteGoal(ex.id)) { notify('Goal deleted'); onClose(); } }}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
    </div>
  );
}
