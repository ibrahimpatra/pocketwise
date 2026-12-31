'use client';

import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFmt, useStore } from '@/data/store';
import { diffDays, todayStr } from '@/lib/dates';
import { applyFilter, balanceTrend, byAccount, byLabel, byPayee, cashFlow, categoryBreakdown, downsample, recordSpan, totals } from '@/lib/stats';
import { decimals, formatCompact } from '@/lib/money';
import type { Nav } from '../App';
import { PeriodBar, usePeriod } from '../Period';
import { CatAvatar } from '../pickers';
import { Card, Empty, Segmented, SectionTitle } from '../ui';

type Tab = 'categories' | 'flow' | 'balance' | 'other';

export function ReportsScreen({ nav }: { nav: Nav }) {
  const { db, ctx } = useStore();
  const fmt = useFmt();
  const period = usePeriod();
  const [tab, setTab] = useState<Tab>('categories');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [other, setOther] = useState<'label' | 'payee' | 'account'>('label');
  const today = todayStr();

  const recs = useMemo(() => applyFilter(db.records, { range: period.range }, ctx), [db.records, period.range, ctx]);
  const t = totals(recs, ctx);
  const range = useMemo(() => period.range ?? recordSpan(db.records, today), [period.range, db.records, today]);
  const days = diffDays(range.to, range.from) + 1;
  const div = 10 ** decimals(fmt.base);

  const breakdown = useMemo(() => categoryBreakdown(recs, kind, ctx), [recs, kind, ctx]);
  const sum = breakdown.reduce((s, x) => s + x.value, 0);
  const flow = useMemo(() => {
    const bucket = days > 62 ? 'month' : 'day';
    return cashFlow(db.records, ctx, range, bucket).map((b) => ({ ...b, income: b.income / div, expense: b.expense / div }));
  }, [db.records, ctx, range, days, div]);
  const trend = useMemo(
    () => downsample(balanceTrend(db.accounts, db.records, ctx, range), 60).map((p) => ({ d: p.date.slice(2), v: p.balance / div })),
    [db.accounts, db.records, ctx, range, div],
  );
  const grouped = useMemo(() => {
    const k = kind;
    return (other === 'label' ? byLabel(recs, k, ctx) : other === 'payee' ? byPayee(recs, k, ctx) : byAccount(recs, k, ctx));
  }, [recs, kind, other, ctx]);
  const nameOf = (key: string) => other === 'label' ? (key ? ctx.labels.get(key)?.name : 'No label') : other === 'payee' ? (key || 'No payee') : ctx.accounts.get(key)?.name;
  const [expanded, setExpanded] = useState<string | null>(null);
  const axis = { fontSize: 12, fill: 'var(--muted)' };
  const tip = { contentStyle: { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, fontSize: 12 }, formatter: (v: unknown) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 }) };

  return (
    <div>
      <PeriodBar />
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Card className="!p-4"><p className="text-caption font-semibold text-muted">Income</p><p className="tabular text-body font-bold text-income">{fmt.money(t.income)}</p></Card>
        <Card className="!p-4"><p className="text-caption font-semibold text-muted">Expenses</p><p className="tabular text-body font-bold text-expense">{fmt.money(-t.expense)}</p></Card>
        <Card className="!p-4"><p className="text-caption font-semibold text-muted">Net</p><p className="tabular text-body font-bold">{fmt.money(t.net, fmt.base, { signed: true })}</p></Card>
      </div>
      <Segmented className="mt-4" value={tab} onChange={setTab} options={[{ value: 'categories', label: 'Categories' }, { value: 'flow', label: 'Cash flow' }, { value: 'balance', label: 'Balance' }, { value: 'other', label: 'More' }]} />

      {(tab === 'categories' || tab === 'other') && <Segmented className="mt-4" value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Income' }]} />}

      {tab === 'categories' && (breakdown.length === 0 ? <Empty icon="trending-up" title="No data" hint="Nothing recorded in this period." /> : (
        <>
          <Card className="mt-4 h-56 !p-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={breakdown.map((b) => ({ name: ctx.categories.get(b.id)?.name, value: b.value / div, id: b.id }))} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} stroke="none" isAnimationActive={false}>
                  {breakdown.map((b) => <Cell key={b.id} fill={ctx.categories.get(b.id)?.color ?? '#888'} />)}
                </Pie>
                <Tooltip {...tip} />
              </PieChart>
            </ResponsiveContainer>
          </Card>
          <SectionTitle>Breakdown</SectionTitle>
          <Card className="divide-y divide-line p-0">
            {breakdown.map((b) => {
              const c = ctx.categories.get(b.id);
              const isOpen = expanded === b.id;
              return (
                <div key={b.id}>
                  <button type="button" className="flex w-full items-center gap-4 px-4 py-4 text-left" onClick={() => setExpanded(isOpen ? null : b.id)} aria-expanded={isOpen}>
                    <CatAvatar cat={c} size={40} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c?.name}</span><span className="text-caption text-muted">{b.count} record{b.count > 1 ? 's' : ''} · {sum ? ((b.value / sum) * 100).toFixed(1) : 0}%</span></span>
                    <span className="tabular font-bold">{fmt.money(b.value)}</span>
                  </button>
                  {isOpen && (
                    <div className="bg-soft/50 px-4 pb-2">
                      {b.direct > 0 && b.children.length > 0 && <div className="flex justify-between py-2 text-body"><span className="text-muted">Without subcategory</span><span className="tabular">{fmt.money(b.direct)}</span></div>}
                      {b.children.map((ch) => <div key={ch.id} className="flex justify-between py-2 text-body"><span>{ctx.categories.get(ch.id)?.name}</span><span className="tabular">{fmt.money(ch.value)}</span></div>)}
                      <button className="py-2 text-caption font-semibold text-primary" onClick={() => nav.openRecords({ categoryId: b.id })}>View records</button>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        </>
      ))}

      {tab === 'flow' && (
        <Card className="mt-4 h-64 !p-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={flow} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
              <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => formatCompact(Number(v) * div, fmt.base)} width={48} />
              <Tooltip {...tip} cursor={{ fill: 'var(--soft)' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="income" name="Income" fill="var(--income)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="expense" name="Expenses" fill="var(--expense)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      {tab === 'balance' && (
        <Card className="mt-4 h-64 !p-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="d" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={40} />
              <YAxis tick={axis} tickLine={false} axisLine={false} domain={['auto', 'auto']} tickFormatter={(v) => formatCompact(Number(v) * div, fmt.base)} width={48} />
              <Tooltip {...tip} />
              <Line type="monotone" dataKey="v" name="Balance" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {tab === 'other' && (
        <>
          <Segmented className="mt-4" value={other} onChange={setOther} options={[{ value: 'label', label: 'Labels' }, { value: 'payee', label: 'Payees' }, { value: 'account', label: 'Accounts' }]} />
          {grouped.length === 0 ? <Empty icon="trending-up" title="No data" /> : (
            <Card className="mt-4 divide-y divide-line p-0">
              {grouped.map((g) => (
                <div key={g.key} className="flex items-center justify-between px-4 py-4">
                  <span className="min-w-0"><span className="block truncate font-semibold">{nameOf(g.key) ?? 'Unknown'}</span><span className="text-caption text-muted">{g.count} record{g.count > 1 ? 's' : ''}</span></span>
                  <span className="tabular font-bold">{fmt.money(g.value)}</span>
                </div>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
