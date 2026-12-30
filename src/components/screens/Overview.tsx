'use client';

import { useMemo } from 'react';
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFmt, useStore } from '@/data/store';
import { balancesByAccount, totalBalance } from '@/lib/balances';
import { addDaysStr, todayStr } from '@/lib/dates';
import { allPending } from '@/lib/planned';
import { applyFilter, balanceTrend, categoryBreakdown, downsample, totals } from '@/lib/stats';
import { budgetProgress } from '@/lib/budgets';
import { formatCompact } from '@/lib/money';
import type { Nav } from '../App';
import { PeriodBar, usePeriod } from '../Period';
import { RecordRow } from '../RecordRow';
import { Button, Card, Empty, ProgressBar, SectionTitle, Avatar } from '../ui';

export function OverviewScreen({ nav }: { nav: Nav }) {
  const { db, ctx } = useStore();
  const fmt = useFmt();
  const period = usePeriod();
  const today = todayStr();
  const opts = { weekStart: db.settings.weekStart, monthStartDay: db.settings.monthStartDay };

  const balances = useMemo(() => balancesByAccount(db.accounts, db.records, today), [db.accounts, db.records, today]);
  const total = totalBalance(db.accounts, balances, fmt.base, db.settings.rates);
  const inPeriod = useMemo(() => applyFilter(db.records, { range: period.range }, ctx), [db.records, period.range, ctx]);
  const t = totals(inPeriod, ctx);
  const spending = useMemo(() => categoryBreakdown(inPeriod, 'expense', ctx).slice(0, 6), [inPeriod, ctx]);
  const spendTotal = spending.reduce((s, x) => s + x.value, 0);

  const trend = useMemo(() => {
    const to = today;
    const from = addDaysStr(to, -29);
    return downsample(balanceTrend(db.accounts, db.records, ctx, { from, to }), 30)
      .map((p) => ({ d: p.date.slice(5), v: p.balance / 10 ** (ctx.base === 'KWD' ? 3 : 2) }));
  }, [db.accounts, db.records, ctx, today]);

  const recent = useMemo(
    () => [...db.records].filter((r) => r.date.slice(0, 10) <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    [db.records, today],
  );
  const due = useMemo(() => allPending(db.planned, today, 7), [db.planned, today]);
  const budgets = db.budgets.slice(0, 3).map((b) => ({ b, p: budgetProgress(b, db.records, ctx, today, opts) }));

  return (
    <div>
      <Card className="mb-3 bg-primary text-primary-fg">
        <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Total balance</p>
        <p className="tabular mt-1 text-3xl font-bold">{fmt.money(total)}</p>
        <p className="mt-1 text-xs opacity-80">{db.accounts.filter((a) => !a.archived).length} accounts</p>
      </Card>

      <PeriodBar />

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card>
          <p className="text-xs font-semibold text-muted">Income</p>
          <p className="tabular mt-1 font-bold text-income">{fmt.money(t.income)}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold text-muted">Expenses</p>
          <p className="tabular mt-1 font-bold text-expense">{fmt.money(-t.expense)}</p>
        </Card>
      </div>
      <Card className="mt-3 flex items-center justify-between">
        <span className="text-sm font-semibold text-muted">Cash flow</span>
        <span className={`tabular font-bold ${t.net >= 0 ? 'text-income' : 'text-expense'}`}>{fmt.money(t.net, fmt.base, { signed: true })}</span>
      </Card>

      {due.length > 0 && (
        <>
          <SectionTitle action={<button className="text-xs font-semibold text-primary" onClick={() => nav.open('planned')}>Open</button>}>Due soon</SectionTitle>
          <Card className="p-0">
            {due.slice(0, 3).map((x, i) => (
              <div key={x.planned.id + x.date} className={`flex items-center justify-between px-3.5 py-3 ${i ? 'border-t border-line' : ''}`}>
                <span className="min-w-0"><span className="block truncate font-semibold">{x.planned.name}</span><span className="text-xs text-muted">{x.status === 'overdue' ? 'Overdue · ' : ''}{fmt.date(x.date)}</span></span>
                <span className="tabular font-bold">{fmt.money(x.planned.amount, ctx.accounts.get(x.planned.accountId)?.currency)}</span>
              </div>
            ))}
          </Card>
        </>
      )}

      <SectionTitle>Spending by category</SectionTitle>
      <Card>
        {spending.length === 0 ? <p className="py-4 text-center text-sm text-muted">No expenses in this period.</p> : (
          <div className="flex items-center gap-4">
            <div className="h-32 w-32 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={spending} dataKey="value" innerRadius={34} outerRadius={60} paddingAngle={2} stroke="none" isAnimationActive={false}>
                    {spending.map((s) => <Cell key={s.id} fill={ctx.categories.get(s.id)?.color ?? '#888'} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="min-w-0 flex-1 space-y-1.5">
              {spending.map((s) => {
                const c = ctx.categories.get(s.id);
                return (
                  <li key={s.id} className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c?.color }} />
                    <span className="min-w-0 flex-1 truncate">{c?.name}</span>
                    <span className="tabular text-xs text-muted">{spendTotal ? Math.round((s.value / spendTotal) * 100) : 0}%</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Card>

      <SectionTitle>Balance, last 30 days</SectionTitle>
      <Card className="h-40 !p-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs><linearGradient id="bal" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.4} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
            <XAxis dataKey="d" tick={{ fontSize: 10, fill: 'var(--muted)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={30} />
            <YAxis hide domain={['auto', 'auto']} />
            <Tooltip formatter={(v) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 })} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12 }} />
            <Area type="monotone" dataKey="v" stroke="var(--primary)" strokeWidth={2} fill="url(#bal)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {budgets.length > 0 && (
        <>
          <SectionTitle action={<button className="text-xs font-semibold text-primary" onClick={() => nav.go('budgets')}>All</button>}>Budgets</SectionTitle>
          <Card className="space-y-4">
            {budgets.map(({ b, p }) => (
              <div key={b.id}>
                <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{b.name}</span><span className="tabular text-muted">{fmt.money(p.spent, b.currency)} / {fmt.money(b.amount, b.currency)}</span></div>
                <ProgressBar pct={p.pct} color={p.over ? 'var(--expense)' : p.pct > 80 ? 'var(--warn)' : 'var(--income)'} marker={p.elapsedPct} />
              </div>
            ))}
          </Card>
        </>
      )}

      <SectionTitle action={<button className="text-xs font-semibold text-primary" onClick={() => nav.go('records')}>All</button>}>Last records</SectionTitle>
      <Card className="divide-y divide-line p-0">
        {recent.length === 0
          ? <Empty icon="🧾" title="No records yet" hint="Tap + to add your first expense or income." action={<Button onClick={() => nav.edit({})}>Add record</Button>} />
          : recent.map((r) => <RecordRow key={r.id} rec={r} onClick={() => nav.edit({ record: r })} />)}
      </Card>
      <span hidden><Avatar icon="" color="#000" />{formatCompact(0, 'USD')}</span>
    </div>
  );
}
