'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Filter, Search, Trash2, X } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { applyFilter, Filter as RecFilter, totals } from '@/lib/stats';
import { dayHeading, dayOf, todayStr } from '@/lib/dates';
import { RecState, RecType } from '@/lib/types';
import type { Nav } from '../App';
import { PeriodBar, usePeriod } from '../Period';
import { CategoryMultiSheet, Checkbox } from '../pickers';
import { RecordRow } from '../RecordRow';
import { useToast } from '../toast';
import { Button, Card, Chip, Empty, Field, IconButton, Input, Sheet, useConfirm } from '../ui';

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
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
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

  const baseDec = fmt.base === 'KWD' || fmt.base === 'BHD' || fmt.base === 'OMR' ? 3 : 2;
  const toMinorBase = (s: string) => (s.trim() && Number.isFinite(Number(s)) ? Math.round(Number(s) * 10 ** baseDec) : undefined);

  const filter: RecFilter = useMemo(() => ({
    range: period.range, text, types, accountIds, categoryIds, labelIds, states,
    minAmount: toMinorBase(min), maxAmount: toMinorBase(max),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [period.range, text, types, accountIds, categoryIds, labelIds, states, min, max, baseDec]);

  const list = useMemo(
    () => applyFilter(db.records, filter, ctx).sort((a, b) => b.date.localeCompare(a.date)),
    [db.records, filter, ctx],
  );
  const t = totals(list, ctx);
  const groups = useMemo(() => {
    const m = new Map<string, typeof list>();
    for (const r of list) { const d = dayOf(r.date); m.set(d, [...(m.get(d) ?? []), r]); }
    return [...m.entries()];
  }, [list]);

  const activeCount = [types.length, accountIds.length, categoryIds.length, labelIds.length, states.length, min ? 1 : 0, max ? 1 : 0].filter(Boolean).length;
  const clearAll = () => { setTypes([]); setAccountIds([]); setCategoryIds([]); setLabelIds([]); setStates([]); setMin(''); setMax(''); };
  const toggle = <T,>(arr: T[], v: T, set: (a: T[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const delSelected = async () => {
    if (!selected.size) return;
    if (await confirm({ title: `Delete ${selected.size} record${selected.size > 1 ? 's' : ''}?`, message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })) {
      if (actions.deleteRecords([...selected])) { notify('Deleted', 'success'); setSelected(new Set()); setSelecting(false); }
    }
  };

  return (
    <div>
      <PeriodBar />
      <div className="mt-3 flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input aria-label="Search records" placeholder="Search" value={text} onChange={(e) => setText(e.target.value)} className="!pl-9" />
        </div>
        <IconButton label="Filters" onClick={() => setOpen(true)} className="relative border border-line bg-card">
          <Filter size={18} />
          {activeCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-fg">{activeCount}</span>}
        </IconButton>
        <IconButton label={selecting ? 'Cancel selection' : 'Select records'} onClick={() => { setSelecting((s) => !s); setSelected(new Set()); }} className="border border-line bg-card">
          {selecting ? <X size={18} /> : <CheckSquare size={18} />}
        </IconButton>
      </div>

      {activeCount > 0 && (
        <div className="mt-2 flex items-center gap-2"><Chip active>{activeCount} filter{activeCount > 1 ? 's' : ''}</Chip><button className="text-xs font-semibold text-primary" onClick={clearAll}>Clear</button></div>
      )}

      <Card className="mt-3 flex justify-between text-sm">
        <span className="text-muted">{list.length} record{list.length === 1 ? '' : 's'}</span>
        <span className="tabular font-bold">
          <span className="text-income">{fmt.money(t.income)}</span> <span className="text-muted">/</span> <span className="text-expense">{fmt.money(-t.expense)}</span>
        </span>
      </Card>

      {selecting && (
        <div className="sticky top-14 z-20 mt-2 flex items-center justify-between rounded-xl bg-primary px-3 py-2 text-primary-fg">
          <button className="text-sm font-semibold" onClick={() => setSelected(selected.size === list.length ? new Set() : new Set(list.map((r) => r.id)))}>
            {selected.size === list.length && list.length > 0 ? 'Select none' : 'Select all'} ({selected.size})
          </button>
          <button aria-label="Delete selected" onClick={delSelected} disabled={!selected.size} className="disabled:opacity-50"><Trash2 size={20} /></button>
        </div>
      )}

      {groups.length === 0 ? (
        <Empty icon="🔎" title="No records found" hint={activeCount || text ? 'Try changing the period or clearing filters.' : 'Nothing recorded in this period.'} />
      ) : groups.map(([day, recs]) => {
        const dt = totals(recs, ctx);
        return (
          <section key={day} className="mt-4">
            <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-bold text-muted">
              <span>{dayHeading(day, fmt.pattern, todayStr())}{day > todayStr() ? ' · upcoming' : ''}</span>
              <span className="tabular">{fmt.money(dt.net, fmt.base, { signed: true })}</span>
            </div>
            <Card className="divide-y divide-line p-0">
              {recs.map((r) => selecting ? (
                <div key={r.id} className="flex items-center">
                  <button type="button" className="pl-3" aria-label="Select record" aria-pressed={selected.has(r.id)}
                    onClick={() => setSelected((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}>
                    <Checkbox on={selected.has(r.id)} />
                  </button>
                  <div className="min-w-0 flex-1 pointer-events-none"><RecordRow rec={r} /></div>
                </div>
              ) : <RecordRow key={r.id} rec={r} onClick={() => nav.edit({ record: r })} />)}
            </Card>
          </section>
        );
      })}

      <Sheet open={open} onClose={() => setOpen(false)} title="Filters" footer={<div className="flex gap-2"><Button variant="soft" className="flex-1" onClick={clearAll}>Clear all</Button><Button className="flex-1" onClick={() => setOpen(false)}>Show {list.length}</Button></div>}>
        <Field label="Type"><div className="flex flex-wrap gap-2">{(['expense', 'income', 'transfer'] as RecType[]).map((x) => <Chip key={x} active={types.includes(x)} onClick={() => toggle(types, x, setTypes)}>{x[0].toUpperCase() + x.slice(1)}</Chip>)}</div></Field>
        <Field label="Accounts"><div className="flex flex-wrap gap-2">{db.accounts.map((a) => <Chip key={a.id} active={accountIds.includes(a.id)} onClick={() => toggle(accountIds, a.id, setAccountIds)}>{a.icon} {a.name}</Chip>)}</div></Field>
        <Field label="Categories">
          <Button variant="outline" className="w-full justify-between" onClick={() => setCatOpen(true)}>{categoryIds.length ? `${categoryIds.length} selected` : 'All categories'}</Button>
        </Field>
        <Field label="Labels">{db.labels.length === 0 ? <p className="text-sm text-muted">No labels yet.</p> : <div className="flex flex-wrap gap-2">{db.labels.map((l) => <Chip key={l.id} active={labelIds.includes(l.id)} onClick={() => toggle(labelIds, l.id, setLabelIds)}>{l.name}</Chip>)}</div>}</Field>
        <Field label="Status"><div className="flex flex-wrap gap-2">{(['cleared', 'uncleared', 'reconciled'] as RecState[]).map((x) => <Chip key={x} active={states.includes(x)} onClick={() => toggle(states, x, setStates)}>{x[0].toUpperCase() + x.slice(1)}</Chip>)}</div></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Min (${fmt.base})`}><Input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} /></Field>
          <Field label={`Max (${fmt.base})`}><Input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} /></Field>
        </div>
      </Sheet>
      <CategoryMultiSheet open={catOpen} onClose={() => setCatOpen(false)} kind="any" values={categoryIds} onChange={setCategoryIds} />
    </div>
  );
}
