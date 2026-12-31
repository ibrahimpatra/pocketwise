'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft, BarChart3, CalendarClock, ChevronRight, CircleDollarSign, Grid2x2, Handshake, House, LayoutList, Plus,
  Settings as Cog, Tag, Target, Tags, Wallet, PiggyBank, Download,
} from 'lucide-react';
import { RecordEditor, EditorInit } from './RecordEditor';
import { Button, IconButton, cx } from './ui';
import { OverviewScreen } from './screens/Overview';
import { RecordsScreen } from './screens/Records';
import { AccountsScreen } from './screens/Accounts';
import { BudgetsScreen } from './screens/Budgets';
import { PlannedScreen } from './screens/Planned';
import { ReportsScreen } from './screens/Reports';
import { GoalsScreen } from './screens/Goals';
import { DebtsScreen } from './screens/Debts';
import { CategoriesScreen } from './screens/Categories';
import { LabelsScreen } from './screens/Labels';
import { SettingsScreen } from './screens/Settings';
import { DataScreen } from './screens/DataTools';
import { useStore } from '@/data/store';

export type TabId = 'overview' | 'records' | 'budgets' | 'accounts' | 'more';
export type SubId = 'planned' | 'reports' | 'goals' | 'debts' | 'categories' | 'labels' | 'settings' | 'data';
export type RecordFilterPreset = { accountId?: string; categoryId?: string; labelId?: string };

export interface Nav {
  tab: TabId;
  sub: SubId | null;
  go(tab: TabId): void;
  open(sub: SubId): void;
  openRecords(filter?: RecordFilterPreset): void;
  recordFilter: RecordFilterPreset | null;
  edit(init: EditorInit): void;
}

const TABS: { id: TabId; label: string; icon: typeof House }[] = [
  { id: 'overview', label: 'Overview', icon: House },
  { id: 'records', label: 'Records', icon: LayoutList },
  { id: 'budgets', label: 'Budgets', icon: CircleDollarSign },
  { id: 'accounts', label: 'Accounts', icon: Wallet },
  { id: 'more', label: 'More', icon: Grid2x2 },
];

const SUBS: { id: SubId; label: string; hint: string; icon: typeof House }[] = [
  { id: 'planned', label: 'Planned payments', hint: 'Recurring and upcoming', icon: CalendarClock },
  { id: 'reports', label: 'Reports', hint: 'Charts and statistics', icon: BarChart3 },
  { id: 'goals', label: 'Goals', hint: 'Savings targets', icon: Target },
  { id: 'debts', label: 'Debts', hint: 'Who owes whom', icon: Handshake },
  { id: 'categories', label: 'Categories', hint: 'Edit your categories', icon: Tags },
  { id: 'labels', label: 'Labels', hint: 'Tags for records', icon: Tag },
  { id: 'data', label: 'Import and export', hint: 'CSV and backup', icon: PiggyBank },
  { id: 'settings', label: 'Settings', hint: 'Currency, theme, account', icon: Cog },
];

export function App() {
  const { db } = useStore();
  const [tab, setTab] = useState<TabId>('overview');
  const [sub, setSub] = useState<SubId | null>(null);
  const [recordFilter, setRecordFilter] = useState<Nav['recordFilter']>(null);
  const [editor, setEditor] = useState<EditorInit | null>(null);

  const nav: Nav = {
    tab, sub, recordFilter,
    go: (t) => { setTab(t); setSub(null); if (t !== 'records') setRecordFilter(null); window.scrollTo(0, 0); },
    open: (s) => { setSub(s); setTab('more'); window.scrollTo(0, 0); },
    openRecords: (f) => { setRecordFilter(f ?? null); setTab('records'); setSub(null); window.scrollTo(0, 0); },
    edit: (init) => setEditor(init),
  };

  const closeEditor = useCallback(() => setEditor(null), []);

  useEffect(() => {
    const h = (e: Event) => setEditor({ initial: (e as CustomEvent).detail.initial });
    window.addEventListener('pw-open-editor', h);
    return () => window.removeEventListener('pw-open-editor', h);
  }, []);

  const noAccounts = db.accounts.length === 0;
  const title = sub ? SUBS.find((s) => s.id === sub)!.label : TABS.find((t) => t.id === tab)!.label;
  const wide = tab === 'overview' && !sub;

  let body;
  if (sub === 'planned') body = <PlannedScreen nav={nav} />;
  else if (sub === 'reports') body = <ReportsScreen nav={nav} />;
  else if (sub === 'goals') body = <GoalsScreen />;
  else if (sub === 'debts') body = <DebtsScreen />;
  else if (sub === 'categories') body = <CategoriesScreen />;
  else if (sub === 'labels') body = <LabelsScreen nav={nav} />;
  else if (sub === 'settings') body = <SettingsScreen />;
  else if (sub === 'data') body = <DataScreen />;
  else if (tab === 'overview') body = <OverviewScreen nav={nav} />;
  else if (tab === 'records') body = <RecordsScreen nav={nav} />;
  else if (tab === 'budgets') body = <BudgetsScreen nav={nav} />;
  else if (tab === 'accounts') body = <AccountsScreen nav={nav} />;
  else body = (
    <ul className="grid gap-2 md:grid-cols-2 md:gap-4">
      {SUBS.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => nav.open(s.id)} className="glass flex w-full items-center gap-4 rounded-3xl p-4 text-left transition duration-200 hover:-translate-y-0">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><s.icon size={24} /></span>
            <span className="min-w-0 flex-1"><span className="block text-body font-bold">{s.label}</span><span className="block text-caption text-muted">{s.hint}</span></span>
            <ChevronRight size={16} className="text-muted" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-dvh md:pl-64">
      {/* sidebar: tablet and desktop */}
      <aside className="glass fixed inset-y-0 left-0 z-40 hidden w-64 flex-col gap-2 rounded-none border-y-0 border-l-0 p-4 md:flex" aria-label="Sidebar">
        <div className="mb-4 flex items-center gap-2 px-2 pt-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-primary-fg"><Wallet size={24} /></span>
          <span className="text-body font-bold">Pocketwise</span>
        </div>
        <Button size="lg" className="mb-4 w-full" disabled={noAccounts} onClick={() => setEditor({})}><Plus size={24} /> New record</Button>
        <nav className="flex flex-col gap-2" aria-label="Main">
          {TABS.map((t) => {
            const active = tab === t.id && !sub;
            return (
              <button
                key={t.id} type="button" onClick={() => nav.go(t.id)} aria-current={active ? 'page' : undefined}
                className={cx('flex h-12 items-center gap-4 rounded-2xl px-4 text-body font-semibold transition duration-200', active ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-soft hover:text-fg')}
              >
                <t.icon size={24} strokeWidth={active ? 2.5 : 2} />{t.label}
              </button>
            );
          })}
        </nav>
        {sub && <p className="mt-auto px-4 text-caption text-muted">Viewing: {title}</p>}
      </aside>

      <div className={cx('mx-auto flex min-h-dvh w-full flex-col', wide ? 'max-w-5xl' : 'max-w-3xl')}>
        <header className="sticky top-0 z-30 flex items-center gap-2 px-4 pb-2 pt-[max(env(safe-area-inset-top),1rem)] md:px-8 md:pt-8">
          {sub && <IconButton label="Back" onClick={() => setSub(null)} className="glass -ml-2"><ArrowLeft size={24} /></IconButton>}
          <h1 className="flex-1 truncate text-display font-bold tracking-tight">{title}</h1>
        </header>
        <main className="flex-1 px-4 pb-40 pt-2 md:px-8 md:pb-24">{body}</main>
      </div>

      <button
        type="button" aria-label="Add record" disabled={noAccounts} onClick={() => setEditor({})}
        className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-fg shadow-[0_16px_40px_-8px_var(--glow)] transition duration-200 hover:scale-105 active:scale-95 disabled:opacity-50 md:hidden"
      >
        <Plus size={32} strokeWidth={2.5} />
      </button>

      {/* bottom bar: phones */}
      <nav className="glass-strong fixed inset-x-0 bottom-0 z-40 flex rounded-t-[32px] border-b-0 px-2 pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
        {TABS.map((t) => {
          const active = tab === t.id && !sub;
          return (
            <button
              key={t.id} type="button" onClick={() => nav.go(t.id)} aria-current={active ? 'page' : undefined}
              className={cx('flex flex-1 flex-col items-center gap-2 pb-2 pt-2 text-caption font-semibold transition duration-200', active ? 'text-primary' : 'text-muted')}
            >
              <span className={cx('flex h-8 w-16 items-center justify-center rounded-full transition duration-200', active && 'bg-primary/10')}><t.icon size={24} strokeWidth={active ? 2.5 : 2} /></span>
              {t.label}
            </button>
          );
        })}
      </nav>

      <RecordEditor init={editor} onClose={closeEditor} />
      <span hidden><Download size={16} /></span>
    </div>
  );
}
