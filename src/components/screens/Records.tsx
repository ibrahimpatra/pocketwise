'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Filter, Search, Trash2, X } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { applyFilter, amountInBase, Filter as RecFilter, totals } from '@/lib/stats';
import { balancesByAccount } from '@/lib/balances';
import { PAYMENT_TYPES } from '@/lib/defaults';
import { dayHeading, dayOf, todayStr } from '@/lib/dates';
import { decimals } from '@/lib/money';
import { PaymentType, RecState, RecType } from '@/lib/types';
import type { Nav } from '../App';
import { PeriodBar, usePeriod } from '../Period';
import { CategoryMultiSheet, Checkbox } from '../pickers';
import { RecordRow } from '../RecordRow';
import { useToast } from '../toast';
import { Button, Card, Chip, Empty, Field, IconButton, Input, Sheet, useConfirm } from '../ui';

type Sort = 'newest' | 'oldest' | 'high' | 'low';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'high', label: 'Highest amount' },
  { value: 'low', label: 'Lowest amount' },
];

export function RecordsScreen({ nav }: { nav: Nav }) {
  const { db, ctx, actions } = useStore();
  const fmt = useFmt();
  const period = usePeriod();
  const confirm = useConfirm();
  const { notify } = useToast();
  const [text, setText] = useState('');
  const [types, setTypes] = useState<RecType[]>([]);
  const [accountIds, setAccountIds] = useState<string[]>(nav.recordFilter?.accountId ? [nav.recordFilter.accountId] : []);
  const [categoryIds, setCategoryIds] = useState<string[]>(nav.recordFilter?.categoryId ? [nav.recordFilter.categoryId] : []);
  const [labelIds, setLabelIds] = useState<string[]>(nav.recordFilter?.labelId ? [nav.recordFilter.labelId] : []);
  const [states, setStates] = useState<RecState[]>([]);
  const [paymentTypes, setPaymentTypes] = useState<PaymentType[]>([]);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [open, setOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!nav.recordFilter) return;
    setAccountIds(nav.recordFilter.accountId ? [nav.recordFilter.accountId] : []);
    setCategoryIds(nav.recordFilter.categoryId ? [nav.recordFilter.categoryId] : []);
    setLabelIds(nav.recordFilter.labelId ? [nav.recordFilter.labelId] : []);
  }, [nav.recordFilter]);

  const baseDec = decimals(fmt.base);
  const toMinorBase = (s: string) => (s.trim() && Number.isFinite(Number(s)) ? Math.round(Number(s) * 10 ** baseDec) : undefined);

  const filter: RecFilter = useMemo(() => ({
    range: period.range, text, types, accountIds, categoryIds, labelIds, states, paymentTypes,
    minAmount: toMinorBase(min), maxAmount: toMinorBase(max),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [period.range, text, types, accountIds, categoryIds, labelIds, states, paymentTypes, min, max, baseDec]);

  const list = useMemo(() => {
    const l = applyFilter(db.records, filter, ctx);
    switch (sort) {
      case 'oldest': return l.sort((a, b) => a.date.localeCompare(b.date));
      case 'high': return l.sort((a, b) => amountInBase(b, ctx) - amountInBase(a, ctx));
      case 'low': return l.sort((a, b) => amountInBase(a, ctx) - amountInBase(b, ctx));
      default: return l.sort((a, b) => b.date.localeCompare(a.date));
    }
  }, [db.records, filter, ctx, sort]);

  const t = totals(list, ctx);
  const byDay = sort === 'newest' || sort === 'oldest';
  const groups = useMemo(() => {
    if (!byDay) return [] as [string, typeof list][];
    const m = new Map<string, typeof list>();
    for (const r of list) { const d = dayOf(r.date); m.set(d, [...(m.get(d) ?? []), r]); }
    return [...m.entries()];
  }, [list, byDay]);

  const soleAccount = accountIds.length === 1 ? db.accounts.find((a) => a.id === accountIds[0]) : undefined;
  const soleBalance = soleAccount ? balancesByAccount(db.accounts, db.records, todayStr()).get(soleAccount.id) ?? 0 : 0;

  const activeCount = [types.length, accountIds.length, categoryIds.length, labelIds.length, states.length, paymentTypes.length, min ? 1 : 0, max ? 1 : 0].filter(Boolean).length;
  const clearAll = () => { setTypes([]); setAccountIds([]); setCategoryIds([]); setLabelIds([]); setStates([]); setPaymentTypes([]); setMin(''); setMax(''); };
  const toggle = <T,>(arr: T[], v: T, set: (a: T[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const delSelected = async () => {
    if (!selected.size) return;
    if (await confirm({ title: `Delete ${selected.size} record${selected.size > 1 ? 's' : ''}?`, message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })) {
      if (actions.deleteRecords([...selected])) { notify('Deleted', 'success'); setSelected(new Set()); setSelecting(false); }
    }
  };

  const rowFor = (r: (typeof list)[number]) => selecting ? (
    <div key={r.id} className="flex items-center">
      <button
        type="button" className="pl-4" aria-label="Select record" aria-pressed={selected.has(r.id)}
        onClick={() => setSelected((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}
      ><Checkbox on={selected.has(r.id)} /></button>
      <div className="pointer-events-none min-w-0 flex-1"><RecordRow rec={r} /></div>
    </div>
  ) : <RecordRow key={r.id} rec={r} onClick={() => nav.edit({ record: r, initial: undefined })} />;

  return (
    <div>
      <PeriodBar />
      <div className="mt-4 flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <Input aria-label="Search records" placeholder="Search" value={text} onChange={(e) => setText(e.target.value)} className="!pl-10" />
        </div>
        <IconButton label="Filters and sorting" onClick={() => setOpen(true)} className="glass relative !h-12 !w-12 !rounded-2xl">
          <Filter size={24} />
          {activeCount > 0 && <span className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-caption font-bold text-primary-fg">{activeCount}</span>}
        </IconButton>
        <IconButton label={selecting ? 'Cancel selection' : 'Select records'} onClick={() => { setSelecting((s) => !s); setSelected(new Set()); }} className="glass !h-12 !w-12 !rounded-2xl">
          {selecting ? <X size={24} /> : <CheckSquare size={24} />}
        </IconButton>
      </div>

      {(activeCount > 0 || sort !== 'newest') && (
        <div className="mt-2 flex items-center gap-2 px-2">
          {activeCount > 0 && <Chip active>{activeCount} filter{activeCount > 1 ? 's' : ''}</Chip>}
          {sort !== 'newest' && <Chip>{SORTS.find((x) => x.value === sort)?.label}</Chip>}
          <button className="text-caption font-semibold text-primary" onClick={() => { clearAll(); setSort('newest'); }}>Reset</button>
        </div>
      )}

      <Card className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption text-muted">
          {list.length} record{list.length === 1 ? '' : 's'}
          {soleAccount && <> · {soleAccount.name} balance <span className="tabular font-semibold text-fg">{fmt.money(soleBalance, soleAccount.currency)}</span></>}
        </span>
        <span className="tabular text-body font-bold">
          <span className="text-income">{fmt.money(t.income)}</span> <span className="text-muted">/</span> <span className="text-expense">{fmt.money(-t.expense)}</span>
        </span>
      </Card>

      {selecting && (
        <div className="glass-strong sticky top-20 z-20 mt-2 flex items-center justify-between rounded-2xl px-4 py-2">
          <button className="text-body font-semibold text-primary" onClick={() => setSelected(selected.size === list.length ? new Set() : new Set(list.map((r) => r.id)))}>
            {selected.size === list.length && list.length > 0 ? 'Select none' : 'Select all'} ({selected.size})
          </button>
          <IconButton label="Delete selected" onClick={delSelected} disabled={!selected.size}><Trash2 size={24} className="text-expense" /></IconButton>
        </div>
      )}

      {list.length === 0 ? (
        <Empty icon="receipt" title="No records found" hint={activeCount || text ? 'Try changing the period or clearing filters.' : 'Nothing recorded in this period.'} />
      ) : byDay ? groups.map(([day, recs]) => {
        const dt = totals(recs, ctx);
        return (
          <section key={day} className="mt-6">
            <div className="mb-2 flex items-center justify-between px-2 text-caption font-semibold text-muted">
              <span>{dayHeading(day, fmt.pattern, todayStr())}{day > todayStr() ? ' · upcoming' : ''}</span>
              <span className="tabular">{fmt.money(dt.net, fmt.base, { signed: true })}</span>
            </div>
            <Card className="divide-y divide-line p-0">{recs.map(rowFor)}</Card>
          </section>
        );
      }) : (
        <Card className="mt-4 divide-y divide-line p-0">{list.map(rowFor)}</Card>
      )}

      <Sheet
        open={open} onClose={() => setOpen(false)} title="Filters" tall
        footer={<div className="flex gap-2"><Button variant="soft" className="flex-1" onClick={() => { clearAll(); setSort('newest'); }}>Clear all</Button><Button className="flex-1" onClick={() => setOpen(false)}>Show {list.length}</Button></div>}
      >
        <Field label="Sort by">
          <div className="flex flex-wrap gap-2">{SORTS.map((x) => <Chip key={x.value} active={sort === x.value} onClick={() => setSort(x.value)}>{x.label}</Chip>)}</div>
        </Field>
        <Field label="Type"><div className="flex flex-wrap gap-2">{(['expense', 'income', 'transfer'] as RecType[]).map((x) => <Chip key={x} active={types.includes(x)} onClick={() => toggle(types, x, setTypes)}>{x[0].toUpperCase() + x.slice(1)}</Chip>)}</div></Field>
        <Field label="Accounts"><div className="flex flex-wrap gap-2">{db.accounts.map((a) => <Chip key={a.id} active={accountIds.includes(a.id)} onClick={() => toggle(accountIds, a.id, setAccountIds)}>{a.name}</Chip>)}</div></Field>
        <Field label="Categories">
          <Button variant="outline" className="w-full justify-between" onClick={() => setCatOpen(true)}>{categoryIds.length ? `${categoryIds.length} selected` : 'All categories'}</Button>
        </Field>
        <Field label="Labels">{db.labels.length === 0 ? <p className="px-2 text-caption text-muted">No labels yet.</p> : <div className="flex flex-wrap gap-2">{db.labels.map((l) => <Chip key={l.id} active={labelIds.includes(l.id)} onClick={() => toggle(labelIds, l.id, setLabelIds)}>{l.name}</Chip>)}</div>}</Field>
        <Field label="Payment type"><div className="flex flex-wrap gap-2">{PAYMENT_TYPES.map((x) => <Chip key={x.value} active={paymentTypes.includes(x.value)} onClick={() => toggle(paymentTypes, x.value, setPaymentTypes)}>{x.label}</Chip>)}</div></Field>
        <Field label="Status"><div className="flex flex-wrap gap-2">{(['cleared', 'uncleared', 'reconciled'] as RecState[]).map((x) => <Chip key={x} active={states.includes(x)} onClick={() => toggle(states, x, setStates)}>{x[0].toUpperCase() + x.slice(1)}</Chip>)}</div></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={`Min (${fmt.base})`}><Input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} /></Field>
          <Field label={`Max (${fmt.base})`}><Input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} /></Field>
        </div>
      </Sheet>
      <CategoryMultiSheet open={catOpen} onClose={() => setCatOpen(false)} kind="any" values={categoryIds} onChange={setCategoryIds} />
    </div>
  );
}
