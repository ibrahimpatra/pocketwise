'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, CalendarClock, ChevronRight, CircleDollarSign, Grid2x2, Handshake, Home, LayoutList, Plus, Settings as Cog, Tag, Target, Tags, Wallet, PiggyBank } from 'lucide-react';
import { RecordEditor, EditorInit } from './RecordEditor';
import { IconButton, cx } from './ui';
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

export interface Nav {
  tab: TabId;
  sub: SubId | null;
  go(tab: TabId): void;
  open(sub: SubId): void;
  openRecords(filter?: { accountId?: string; categoryId?: string; labelId?: string }): void;
  recordFilter: { accountId?: string; categoryId?: string; labelId?: string } | null;
  edit(init: EditorInit): void;
}

const TABS: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'records', label: 'Records', icon: LayoutList },
  { id: 'budgets', label: 'Budgets', icon: CircleDollarSign },
  { id: 'accounts', label: 'Accounts', icon: Wallet },
  { id: 'more', label: 'More', icon: Grid2x2 },
];

const SUBS: { id: SubId; label: string; hint: string; icon: typeof Home }[] = [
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
    <ul className="space-y-2">
      {SUBS.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => nav.open(s.id)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-3.5 text-left">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary"><s.icon size={20} /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{s.label}</span><span className="block text-xs text-muted">{s.hint}</span></span>
            <ChevronRight size={18} className="text-muted" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-1 bg-bg/95 px-3 pb-2 pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur">
        {sub && <IconButton label="Back" onClick={() => { setSub(null); }}><ArrowLeft size={20} /></IconButton>}
        <h1 className={cx('flex-1 truncate text-xl font-bold', !sub && 'pl-2')}>{title}</h1>
      </header>
      <main className="flex-1 px-4 pb-32 pt-1">{body}</main>

      {(
        <button
          type="button" aria-label="Add record" disabled={noAccounts} onClick={() => setEditor({})}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-[max(1rem,calc(50vw-14rem+1rem))] z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-fg shadow-xl transition active:scale-95 disabled:opacity-50"
        >
          <Plus size={28} />
        </button>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-md border-t border-line bg-card pb-[env(safe-area-inset-bottom)]" aria-label="Main">
        {TABS.map((t) => (
          <button
            key={t.id} type="button" onClick={() => nav.go(t.id)} aria-current={tab === t.id && !sub ? 'page' : undefined}
            className={cx('flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold', tab === t.id ? 'text-primary' : 'text-muted')}
          >
            <t.icon size={22} />{t.label}
          </button>
        ))}
      </nav>

      <RecordEditor init={editor} onClose={closeEditor} />
    </div>
  );
}
