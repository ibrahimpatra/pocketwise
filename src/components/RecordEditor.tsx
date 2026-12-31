'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, Copy, Delete, Keyboard, Trash2, Zap } from 'lucide-react';
import { useStore } from '@/data/store';
import { useToast } from './toast';
import { evaluate, isExpression } from '@/lib/calc';
import { convertMinor } from '@/lib/convert';
import { PAYMENT_TYPES } from '@/lib/defaults';
import { fromInputDateTime, nowLocal, toInputDateTime } from '@/lib/dates';
import { uid } from '@/lib/id';
import { getPref, LAST_ACCOUNT_KEY, setPref } from '@/lib/prefs';
import { decimals, formatMoney, minorToInput, toMinor } from '@/lib/money';
import { MISSING_CATEGORY_ID, PaymentType, Rec, RecState, RecType, Template } from '@/lib/types';
import { AccountField, CategoryField, LabelField } from './pickers';
import { Button, Chip, cx, Field, Input, Segmented, Select, Sheet, useConfirm } from './ui';

export interface EditorInit {
  record?: Rec; // edit existing
  initial?: Partial<Rec>; // prefill a new one
}

const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', 'back', '+'];

export function RecordEditor({ init, onClose }: { init: EditorInit | null; onClose: () => void }) {
  return (
    <Sheet open={!!init} onClose={onClose} title={init?.record ? 'Edit record' : 'New record'} tall>
      {init && <EditorBody key={init.record?.id ?? 'new'} init={init} onClose={onClose} />}
    </Sheet>
  );
}

function EditorBody({ init, onClose }: { init: EditorInit; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const editing = init.record;
  const seed = editing ?? init.initial;

  const firstAccount = useMemo(
    () => [...db.accounts].filter((a) => !a.archived).sort((a, b) => a.order - b.order)[0],
    [db.accounts],
  );

  const preferredAccount = useMemo(() => {
    const usable = (id?: string | null) => (id && db.accounts.some((a) => a.id === id && !a.archived) ? id : undefined);
    return usable(db.settings.defaultAccountId) ?? usable(getPref(LAST_ACCOUNT_KEY)) ?? firstAccount?.id ?? '';
  }, [db.accounts, db.settings.defaultAccountId, firstAccount]);

  const [type, setType] = useState<RecType>(seed?.type ?? 'expense');
  const [accountId, setAccountId] = useState(seed?.accountId ?? preferredAccount);
  const [toAccountId, setToAccountId] = useState(seed?.toAccountId ?? '');
  const acc = db.accounts.find((a) => a.id === accountId);
  const toAcc = db.accounts.find((a) => a.id === toAccountId);

  const [amountText, setAmountText] = useState(seed?.amount && acc ? minorToInput(seed.amount, acc.currency) : '');
  const [toAmountText, setToAmountText] = useState(seed?.toAmount && toAcc ? minorToInput(seed.toAmount, toAcc.currency) : '');
  const [toTouched, setToTouched] = useState(Boolean(editing?.toAmount));
  const [categoryId, setCategoryId] = useState<string | null>(seed?.categoryId ?? null);
  const [labelIds, setLabelIds] = useState<string[]>(seed?.labelIds ?? []);
  const [date, setDate] = useState(toInputDateTime(seed?.date ?? nowLocal()));
  const [payee, setPayee] = useState(seed?.payee ?? '');
  const [note, setNote] = useState(seed?.note ?? '');
  const [paymentType, setPaymentType] = useState<PaymentType>(seed?.paymentType ?? 'cash');
  const [state, setState] = useState<RecState>(seed?.state ?? 'cleared');
  const [keypad, setKeypad] = useState(true);
  const [error, setError] = useState('');
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');

  // ----- amounts -----
  const value = evaluate(amountText);
  const amountMinor = value !== null && acc ? toMinor(value, acc.currency) : 0;
  const crossCurrency = type === 'transfer' && !!acc && !!toAcc && acc.currency !== toAcc.currency;

  useEffect(() => {
    if (!crossCurrency || toTouched || !acc || !toAcc) return;
    setToAmountText(amountMinor > 0 ? minorToInput(convertMinor(amountMinor, acc.currency, toAcc.currency, db.settings.rates), toAcc.currency) : '');
  }, [crossCurrency, toTouched, amountMinor, acc, toAcc, db.settings.rates]);

  const press = (k: string) => {
    setError('');
    if (k === 'back') return setAmountText((t) => t.slice(0, -1));
    setAmountText((t) => (t.length >= 24 ? t : t + k));
  };
  const equals = () => {
    const v = evaluate(amountText.replace(/[+\-−×÷*/]+$/, ''));
    if (v !== null && acc) setAmountText(minorToInput(toMinor(v, acc.currency), acc.currency));
  };

  // when the account's currency has fewer decimals, avoid silently dropping digits
  const dec = acc ? decimals(acc.currency) : 2;
  const roundedNotice = value !== null && acc && Math.abs(value * 10 ** dec - Math.round(value * 10 ** dec)) > 1e-6;

  const payees = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of db.records) if (r.payee) m.set(r.payee, (m.get(r.payee) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([p]) => p);
  }, [db.records]);

  const kind = type === 'income' ? 'income' : 'expense';
  const selectedCat = categoryId ? db.categories.find((c) => c.id === categoryId) : undefined;
  const catKindOk = !selectedCat || selectedCat.kind === 'both' || selectedCat.kind === kind;
  const effectiveCategory = type === 'transfer' ? null : catKindOk ? categoryId : null;

  const switchType = (t: RecType) => {
    setType(t);
    setError('');
    if (t !== 'transfer' && selectedCat && selectedCat.kind !== 'both' && selectedCat.kind !== (t === 'income' ? 'income' : 'expense')) setCategoryId(null);
  };

  const build = (): Rec | null => {
    if (!acc) { setError('Please choose an account.'); return null; }
    if (value === null || amountMinor <= 0) { setError('Enter a valid amount greater than zero.'); return null; }
    if (!date) { setError('Please choose a date and time.'); return null; }
    const rec: Rec = {
      id: editing?.id ?? uid(), type, accountId: acc.id, amount: amountMinor,
      categoryId: type === 'transfer' ? null : effectiveCategory ?? MISSING_CATEGORY_ID,
      labelIds, date: fromInputDateTime(date), note: note.trim(), payee: payee.trim(), paymentType, state,
      plannedId: editing?.plannedId, occurrence: editing?.occurrence, debtId: editing?.debtId, goalId: editing?.goalId,
    };
    if (type === 'transfer') {
      if (!toAcc) { setError('Please choose the destination account.'); return null; }
      if (toAcc.id === acc.id) { setError('Choose two different accounts for a transfer.'); return null; }
      rec.toAccountId = toAcc.id;
      if (crossCurrency) {
        const tv = evaluate(toAmountText);
        const tm = tv !== null ? toMinor(tv, toAcc.currency) : 0;
        if (tm <= 0) { setError('Enter the amount received in the destination account.'); return null; }
        rec.toAmount = tm;
      } else rec.toAmount = amountMinor;
    }
    return rec;
  };

  const save = () => {
    const rec = build();
    if (!rec) return;
    if (actions.saveRecord(rec)) {
      setPref(LAST_ACCOUNT_KEY, rec.accountId);
      notify(editing ? 'Record updated' : 'Record added', 'success');
      onClose();
    }
  };

  /** Save, then clear amount, note and payee so the next record can be entered straight away. */
  const saveAndNew = () => {
    const rec = build();
    if (!rec) return;
    if (actions.saveRecord(rec)) {
      setPref(LAST_ACCOUNT_KEY, rec.accountId);
      notify('Record added. Ready for the next one.', 'success');
      setAmountText(''); setToAmountText(''); setToTouched(false);
      setNote(''); setPayee(''); setError('');
      setDate(toInputDateTime(nowLocal()));
    }
  };

  const remove = async () => {
    if (!editing) return;
    if (await confirm({ title: 'Delete this record?', message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })) {
      if (actions.deleteRecords([editing.id])) { notify('Record deleted'); onClose(); }
    }
  };

  const saveTemplate = () => {
    if (!acc || !tplName.trim()) return;
    const t: Template = {
      id: uid(), name: tplName.trim(), type, accountId: acc.id, toAccountId: type === 'transfer' ? toAccountId || undefined : undefined,
      amount: amountMinor, categoryId: effectiveCategory, labelIds, payee: payee.trim(), note: note.trim(),
    };
    if (actions.saveTemplate(t)) { notify('Template saved', 'success'); setTplOpen(false); setTplName(''); }
  };

  const applyTemplate = (t: Template) => {
    const a = db.accounts.find((x) => x.id === t.accountId);
    setType(t.type);
    setAccountId(t.accountId);
    setToAccountId(t.toAccountId ?? '');
    setAmountText(t.amount > 0 && a ? minorToInput(t.amount, a.currency) : '');
    setCategoryId(t.categoryId);
    setLabelIds(t.labelIds);
    setPayee(t.payee);
    setNote(t.note);
    setToTouched(false);
  };

  const templates = editing ? [] : db.templates;

  if (!firstAccount && !acc) {
    return <p className="py-8 text-center text-caption text-muted">Create an account first (Accounts tab) before adding records.</p>;
  }

  return (
    <div className="pb-2">
      <Segmented
        className="mb-4" value={type} onChange={switchType}
        options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }]}
      />

      {templates.length > 0 && (
        <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto" aria-label="Templates">
          {templates.map((t) => <Chip key={t.id} onClick={() => applyTemplate(t)}><Zap size={16} />{t.name}</Chip>)}
        </div>
      )}

      {/* amount */}
      <div className={cx('mb-4 rounded-2xl p-4', type === 'income' ? 'bg-income/10' : type === 'expense' ? 'bg-expense/10' : 'bg-primary/10')}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-caption font-bold uppercase tracking-wide text-muted">Amount</span>
          <span className="text-caption font-bold text-muted">{acc?.currency}</span>
        </div>
        <input
          aria-label="Amount" inputMode="none" autoComplete="off" placeholder="0" value={amountText}
          onChange={(e) => { setError(''); setAmountText(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (isExpression(amountText)) equals(); else save(); } }}
          className="tabular w-full bg-transparent text-right text-display font-bold outline-none placeholder:text-muted/50"
        />
        <div className="h-6 text-right text-caption text-muted">
          {isExpression(amountText) && value !== null && acc && <>= {formatMoney(toMinor(value, acc.currency), acc.currency)}</>}
          {roundedNotice && <span className="ml-2 text-warn">rounded to {dec} decimals</span>}
        </div>
        {keypad && (
          <div className="mt-2 grid grid-cols-4 gap-2" role="group" aria-label="Calculator keypad">
            {KEYS.map((k) => (
              <button
                key={k} type="button" onClick={() => press(k)} aria-label={k === 'back' ? 'Backspace' : k}
                className={cx('flex h-12 items-center justify-center rounded-xl text-body font-semibold active:scale-95',
                  /[÷×−+]/.test(k) ? 'bg-primary/20 text-primary' : 'bg-card')}
              >
                {k === 'back' ? <Delete size={24} /> : k}
              </button>
            ))}
            <button type="button" onClick={() => setAmountText('')} className="col-span-2 h-12 rounded-xl bg-card text-body font-semibold">Clear</button>
            <button type="button" onClick={equals} className="col-span-2 h-12 rounded-xl bg-card text-body font-semibold">=</button>
          </div>
        )}
        <button type="button" onClick={() => setKeypad((k) => !k)} className="mt-2 flex items-center gap-2 text-caption font-semibold text-muted">
          <Keyboard size={16} /> {keypad ? 'Hide keypad' : 'Show keypad'}
        </button>
      </div>

      <Field label={type === 'transfer' ? 'From account' : 'Account'}>
        <AccountField
          value={accountId} onChange={(a) => { setAccountId(a.id); setToTouched(false); if (a.id === toAccountId) setToAccountId(''); }}
          includeArchived={editing?.accountId === accountId}
        />
      </Field>

      {type === 'transfer' ? (
        <>
          <div className="-mt-2 mb-2 flex justify-center">
            <button
              type="button" aria-label="Swap accounts" disabled={!toAccountId}
              onClick={() => { setAccountId(toAccountId); setToAccountId(accountId); setToTouched(false); }}
              className="rounded-full bg-soft p-2 disabled:opacity-40"
            ><ArrowDownUp size={16} /></button>
          </div>
          <Field label="To account">
            <AccountField
              value={toAccountId} excludeId={accountId} placeholder="Choose destination"
              onChange={(a) => { setToAccountId(a.id); setToTouched(false); }} includeArchived={editing?.toAccountId === toAccountId}
            />
          </Field>
          {crossCurrency && toAcc && (
            <Field label={`Amount received (${toAcc.currency})`} hint="Converted with your saved rates. Edit it to match the real amount.">
              <Input
                inputMode="decimal" value={toAmountText} placeholder="0"
                onChange={(e) => { setToTouched(true); setError(''); setToAmountText(e.target.value); }}
              />
            </Field>
          )}
        </>
      ) : (
        <Field label="Category">
          <CategoryField kind={kind} value={effectiveCategory} onChange={(c) => setCategoryId(c.id)} placeholder="Missing category" />
        </Field>
      )}

      <Field label="Date and time">
        <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>

      {type !== 'transfer' && (
        <Field label="Payee">
          <Input list="payee-list" value={payee} maxLength={80} placeholder="Who did you pay / receive from?" onChange={(e) => setPayee(e.target.value)} />
          <datalist id="payee-list">{payees.map((p) => <option key={p} value={p} />)}</datalist>
        </Field>
      )}

      <Field label="Note">
        <Input value={note} maxLength={300} placeholder="Add a note" onChange={(e) => setNote(e.target.value)} />
      </Field>

      <Field label="Labels"><LabelField values={labelIds} onChange={setLabelIds} /></Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Payment type">
          <Select value={paymentType} onChange={(e) => setPaymentType(e.target.value as PaymentType)}>
            {PAYMENT_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={state} onChange={(e) => setState(e.target.value as RecState)}>
            <option value="cleared">Cleared</option>
            <option value="uncleared">Uncleared</option>
            <option value="reconciled">Reconciled</option>
          </Select>
        </Field>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl bg-expense/10 px-4 py-2 text-body font-medium text-expense">{error}</p>}

      <div className="sticky bottom-0 -mx-6 mt-2 flex gap-2 border-t border-line bg-card/80 px-6 pb-2 pt-4 backdrop-blur-md">
        {editing && <Button variant="soft" aria-label="Delete record" onClick={remove}><Trash2 size={24} className="text-expense" /></Button>}
        {editing && (
          <Button variant="soft" aria-label="Duplicate record" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('pw-open-editor', { detail: { initial: { ...editing, id: undefined, plannedId: undefined, occurrence: undefined, debtId: undefined, goalId: undefined, date: nowLocal() } } })); }}>
            <Copy size={24} />
          </Button>
        )}
        {!editing && <Button variant="soft" aria-label="Save as template" title="Save as template" onClick={() => setTplOpen((o) => !o)} disabled={amountMinor <= 0}><Zap size={24} /></Button>}
        {!editing && <Button variant="soft" size="lg" className="!px-4 whitespace-nowrap" onClick={saveAndNew}>Save &amp; new</Button>}
        <Button className="flex-1 !px-4 whitespace-nowrap" size="lg" onClick={save}>{editing ? 'Save changes' : 'Save record'}</Button>
      </div>

      {tplOpen && (
        <div className="mt-4 flex gap-2">
          <Input placeholder="Template name" value={tplName} maxLength={40} onChange={(e) => setTplName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveTemplate()} />
          <Button onClick={saveTemplate} disabled={!tplName.trim()}>Save</Button>
        </div>
      )}
    </div>
  );
}
