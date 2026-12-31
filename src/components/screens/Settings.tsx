'use client';

import { useState } from 'react';
import { useAuth } from '@/data/auth';
import { useStore } from '@/data/store';
import { CURRENCIES, CURRENCY_MAP } from '@/lib/currencies';
import { rateOf } from '@/lib/convert';
import { DateFormat } from '@/lib/types';
import { useToast } from '../toast';
import { Button, Card, Field, Input, SectionTitle, Segmented, Select, useConfirm } from '../ui';

export function SettingsScreen() {
  const { db, actions, backendKind } = useStore();
  const auth = useAuth();
  const { notify } = useToast();
  const confirm = useConfirm();
  const s = db.settings;
  const [rateCode, setRateCode] = useState('');
  const [rateVal, setRateVal] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const used = new Set<string>([s.baseCurrency, ...db.accounts.map((a) => a.currency), ...db.budgets.map((b) => b.currency), ...db.goals.map((g) => g.currency), ...db.debts.map((d) => d.currency)]);
  const foreign = [...used].filter((c) => c !== s.baseCurrency);

  const setRate = () => {
    const v = Number(rateVal);
    if (!rateCode || !Number.isFinite(v) || v <= 0) return notify('Enter a rate greater than zero.', 'error');
    if (actions.updateSettings({ rates: { ...s.rates, [rateCode]: v } })) { setRateVal(''); notify('Rate saved', 'success'); }
  };

  const refreshRates = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
      if (json.result !== 'success' || !json.rates) throw new Error('bad response');
      const next: Record<string, number> = { ...s.rates };
      for (const c of CURRENCIES) { const r = json.rates[c.code]; if (typeof r === 'number' && r > 0) next[c.code] = r; }
      if (actions.updateSettings({ rates: next, ratesUpdatedAt: new Date().toISOString() })) notify('Exchange rates updated', 'success');
    } catch {
      notify('Could not fetch live rates. Using your saved rates.', 'error');
    } finally { setRefreshing(false); }
  };

  return (
    <div>
      <SectionTitle>Account</SectionTitle>
      <Card className="flex items-center justify-between">
        <div className="min-w-0"><p className="truncate font-semibold">{auth.user?.email ?? 'Local mode'}</p><p className="text-caption text-muted">{backendKind === 'firebase' ? 'Synced with Firebase' : 'Saved in this browser only'}</p></div>
        {auth.mode === 'firebase' && <Button variant="soft" size="sm" onClick={() => auth.signOut()}>Sign out</Button>}
      </Card>

      <SectionTitle>Preferences</SectionTitle>
      <Card>
        <Field label="Main currency" hint="Totals and reports are shown in this currency.">
          <Select value={s.baseCurrency} onChange={(e) => actions.updateSettings({ baseCurrency: e.target.value })}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}</Select>
        </Field>
        <Field label="Default account" hint="Preselected when you add a new record. “Last used” remembers your most recent account on this device.">
          <Select value={s.defaultAccountId ?? ''} onChange={(e) => actions.updateSettings({ defaultAccountId: e.target.value || undefined })}>
            <option value="">Last used</option>
            {db.accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order).map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </Select>
        </Field>
        <Field label="Theme"><Segmented value={s.theme} onChange={(theme) => actions.updateSettings({ theme })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></Field>
        <Field label="Date format"><Select value={s.dateFormat} onChange={(e) => actions.updateSettings({ dateFormat: e.target.value as DateFormat })}><option value="dd/MM/yyyy">31/12/2026</option><option value="MM/dd/yyyy">12/31/2026</option><option value="yyyy-MM-dd">2026-12-31</option></Select></Field>
        <Field label="Week starts on"><Select value={String(s.weekStart)} onChange={(e) => actions.updateSettings({ weekStart: Number(e.target.value) as 0 | 1 | 6 })}><option value="1">Monday</option><option value="0">Sunday</option><option value="6">Saturday</option></Select></Field>
        <Field label="Month starts on day" hint="Set to your payday (1–28) so “month” follows your salary cycle.">
          <Select value={String(s.monthStartDay)} onChange={(e) => actions.updateSettings({ monthStartDay: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}</Select>
        </Field>
      </Card>

      <SectionTitle>Exchange rates</SectionTitle>
      <Card>
        <p className="mb-4 text-caption text-muted">Used for totals across currencies. {s.ratesUpdatedAt ? `Live rates updated ${new Date(s.ratesUpdatedAt).toLocaleDateString()}.` : 'Built-in approximate rates are used until you refresh or edit them.'}</p>
        <Button variant="outline" className="mb-4 w-full" onClick={refreshRates} disabled={refreshing}>{refreshing ? 'Updating…' : 'Update from the internet'}</Button>
        {foreign.map((c) => (
          <div key={c} className="flex items-center justify-between border-t border-line py-2 text-body"><span>1 {s.baseCurrency} = </span><span className="tabular font-semibold">{(rateOf(c, s.rates) / rateOf(s.baseCurrency, s.rates)).toPrecision(5)} {c}</span></div>
        ))}
        <div className="mt-4 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Field label="Currency"><Select value={rateCode} onChange={(e) => setRateCode(e.target.value)}><option value="">Select</option>{CURRENCIES.filter((c) => c.code !== 'USD').map((c) => <option key={c.code}>{c.code}</option>)}</Select></Field>
          <Field label="Per 1 USD"><Input inputMode="decimal" value={rateVal} placeholder={rateCode ? String(CURRENCY_MAP[rateCode]?.perUsd) : ''} onChange={(e) => setRateVal(e.target.value)} /></Field>
          <Button className="mb-4" onClick={setRate}>Set</Button>
        </div>
      </Card>

      <SectionTitle>Danger zone</SectionTitle>
      <Card>
        <Button variant="danger" className="w-full" onClick={async () => {
          if (await confirm({ title: 'Erase all data?', message: 'Deletes every account, record, budget, goal and debt, and restarts setup. This cannot be undone. Export a backup first.', confirmLabel: 'Erase everything', danger: true })) {
            if (actions.wipe()) notify('All data erased');
          }
        }}>Erase all data</Button>
      </Card>
    </div>
  );
}
