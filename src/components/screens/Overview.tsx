'use client';

import { useMemo } from 'react';
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff, Plus } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { balancesByAccount, totalBalance } from '@/lib/balances';
import { addDaysStr, todayStr } from '@/lib/dates';
import { allPending } from '@/lib/planned';
import { applyFilter, balanceTrend, categoryBreakdown, downsample, totals } from '@/lib/stats';
import { budgetProgress } from '@/lib/budgets';
import { HIDE_BALANCE_KEY, usePref } from '@/lib/prefs';
import type { Nav } from '../App';
import { AppIcon } from '../icons';
import { PeriodBar, usePeriod } from '../Period';
import { RecordRow } from '../RecordRow';
import { Button, Card, cx, Empty, IconButton, ProgressBar, SectionTitle } from '../ui';

const HIDDEN = '••••••';

export function OverviewScreen({ nav }: { nav: Nav }) {
  const { db, ctx } = useStore();
  const fmt = useFmt();
  const period = usePeriod();
  const [hideRaw, setHide] = usePref(HIDE_BALANCE_KEY, '0');
  const hidden = hideRaw === '1';
  const show = (s: string) => (hidden ? HIDDEN : s);
  const today = todayStr();
  const opts = { weekStart: db.settings.weekStart, monthStartDay: db.settings.monthStartDay };

  const balances = useMemo(() => balancesByAccount(db.accounts, db.records, today), [db.accounts, db.records, today]);
  const total = totalBalance(db.accounts, balances, fmt.base, db.settings.rates);
  const inPeriod = useMemo(() => applyFilter(db.records, { range: period.range }, ctx), [db.records, period.range, ctx]);
  const t = totals(inPeriod, ctx);
  const spending = useMemo(() => categoryBreakdown(inPeriod, 'expense', ctx).slice(0, 6), [inPeriod, ctx]);
  const spendTotal = spending.reduce((s, x) => s + x.value, 0);
  const accounts = useMemo(() => [...db.accounts].filter((a) => !a.archived).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)), [db.accounts]);

  const trend = useMemo(() => {
    const to = today;
    const from = addDaysStr(to, -29);
    const div = 10 ** (['KWD', 'BHD', 'OMR', 'JOD', 'IQD', 'TND'].includes(ctx.base) ? 3 : 2);
    return downsample(balanceTrend(db.accounts, db.records, ctx, { from, to }), 30).map((p) => ({ d: p.date.slice(5), v: p.balance / div }));
  }, [db.accounts, db.records, ctx, today]);

  const recent = useMemo(
    () => [...db.records].filter((r) => r.date.slice(0, 10) <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    [db.records, today],
  );
  const due = useMemo(() => allPending(db.planned, today, 7), [db.planned, today]);
  const budgets = db.budgets.slice(0, 3).map((b) => ({ b, p: budgetProgress(b, db.records, ctx, today, opts) }));

  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div>
        {/* hero: the one lit card on this screen */}
        <section className="glass glow rounded-3xl p-6" aria-label="Total balance">
          <div className="flex items-center justify-between">
            <p className="text-caption font-semibold text-muted">Total balance</p>
            <IconButton label={hidden ? 'Show balances' : 'Hide balances'} onClick={() => setHide(hidden ? '0' : '1')} className="-mr-2 -mt-2">
              {hidden ? <EyeOff size={24} /> : <Eye size={24} />}
            </IconButton>
          </div>
          <p className="tabular text-display font-bold">{show(fmt.money(total))}</p>
          <p className="text-caption text-muted">{accounts.length} account{accounts.length === 1 ? '' : 's'} · {period.label}: <span className={cx('font-semibold', t.net >= 0 ? 'text-income' : 'text-expense')}>{show(fmt.money(t.net, fmt.base, { signed: true }))}</span></p>
        </section>

        {/* accounts strip */}
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 md:-mx-8 md:px-8 lg:mx-0 lg:px-0" aria-label="Accounts">
          {accounts.map((a) => (
            <button
              key={a.id} type="button" onClick={() => nav.openRecords({ accountId: a.id })}
              className="glass flex w-48 shrink-0 flex-col gap-2 rounded-3xl p-4 text-left transition duration-200 hover:-translate-y-0"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ background: a.color }}><AppIcon name={a.icon} size={24} /></span>
              <span className="min-w-0">
                <span className="block truncate text-caption text-muted">{a.name}</span>
                <span className="tabular block truncate text-body font-bold">{show(fmt.money(balances.get(a.id) ?? 0, a.currency))}</span>
              </span>
            </button>
          ))}
          <button
            type="button" onClick={() => nav.go('accounts')} aria-label="Manage accounts"
            className="flex w-16 shrink-0 items-center justify-center rounded-3xl border border-dashed border-line text-muted transition duration-200 hover:text-primary"
          ><Plus size={24} /></button>
        </div>

        <div className="mt-4"><PeriodBar /></div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Card className="flex flex-col gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-income/10 text-income"><ArrowDownLeft size={24} /></span>
            <span className="min-w-0"><span className="block text-caption text-muted">Income</span><span className="tabular block whitespace-nowrap text-body font-bold">{show(fmt.money(t.income))}</span></span>
          </Card>
          <Card className="flex flex-col gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-expense/10 text-expense"><ArrowUpRight size={24} /></span>
            <span className="min-w-0"><span className="block text-caption text-muted">Expenses</span><span className="tabular block whitespace-nowrap text-body font-bold">{show(fmt.money(-t.expense))}</span></span>
          </Card>
        </div>

        {due.length > 0 && (
          <>
            <SectionTitle action={<button className="text-caption font-semibold text-primary" onClick={() => nav.open('planned')}>See all</button>}>Due soon</SectionTitle>
            <Card className="divide-y divide-line p-0">
              {due.slice(0, 3).map((x) => (
                <div key={x.planned.id + x.date} className="flex items-center justify-between gap-4 p-4">
                  <span className="min-w-0"><span className="block truncate text-body font-semibold">{x.planned.name}</span><span className="text-caption text-muted">{x.status === 'overdue' ? 'Overdue · ' : ''}{fmt.date(x.date)}</span></span>
                  <span className="tabular text-body font-bold">{fmt.money(x.planned.amount, ctx.accounts.get(x.planned.accountId)?.currency)}</span>
                </div>
              ))}
            </Card>
          </>
        )}

        <SectionTitle action={<button className="text-caption font-semibold text-primary" onClick={() => nav.go('records')}>See all</button>}>Latest records</SectionTitle>
        <Card className="divide-y divide-line p-0">
          {recent.length === 0
            ? <Empty icon="receipt" title="No records yet" hint="Add your first expense or income." action={<Button onClick={() => nav.edit({})}>Add record</Button>} />
            : recent.map((r) => <RecordRow key={r.id} rec={r} onClick={() => nav.edit({ record: r })} />)}
        </Card>
      </div>

      <div>
        <SectionTitle className="lg:mt-0">Spending</SectionTitle>
        <Card>
          {spending.length === 0 ? <p className="py-8 text-center text-caption text-muted">No expenses in this period.</p> : (
            <div className="flex items-center gap-6">
              <div className="h-32 w-32 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={spending} dataKey="value" innerRadius={40} outerRadius={64} paddingAngle={2} stroke="none" isAnimationActive={false}>
                      {spending.map((s) => <Cell key={s.id} fill={ctx.categories.get(s.id)?.color ?? '#888'} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="min-w-0 flex-1 space-y-2">
                {spending.map((s) => {
                  const c = ctx.categories.get(s.id);
                  return (
                    <li key={s.id} className="flex items-center gap-2 text-caption">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c?.color }} />
                      <span className="min-w-0 flex-1 truncate">{c?.name}</span>
                      <span className="tabular text-muted">{spendTotal ? Math.round((s.value / spendTotal) * 100) : 0}%</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Card>

        <SectionTitle>Balance, last 30 days</SectionTitle>
        <Card className="h-48 !p-2">
          {hidden ? <p className="flex h-full items-center justify-center text-caption text-muted">Hidden</p> : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <defs><linearGradient id="bal" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.3} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="d" tick={{ fontSize: 12, fill: 'var(--muted)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={32} />
                <YAxis hide domain={['auto', 'auto']} />
                <Tooltip formatter={(v) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 })} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, fontSize: 12 }} />
                <Area type="monotone" dataKey="v" stroke="var(--primary)" strokeWidth={2} fill="url(#bal)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>

        {budgets.length > 0 && (
          <>
            <SectionTitle action={<button className="text-caption font-semibold text-primary" onClick={() => nav.go('budgets')}>See all</button>}>Budgets</SectionTitle>
            <Card className="space-y-4">
              {budgets.map(({ b, p }) => (
                <div key={b.id}>
                  <div className="mb-2 flex justify-between gap-2"><span className="truncate text-body font-semibold">{b.name}</span><span className="tabular shrink-0 text-caption text-muted">{show(fmt.money(p.spent, b.currency))} / {show(fmt.money(b.amount, b.currency))}</span></div>
                  <ProgressBar pct={p.pct} color={p.over ? 'var(--expense)' : p.pct > 80 ? 'var(--warn)' : 'var(--income)'} marker={p.elapsedPct} />
                </div>
              ))}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
