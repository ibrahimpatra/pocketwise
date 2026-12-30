'use client';

import { useState } from 'react';
import { useStore } from '@/data/store';
import { CURRENCIES } from '@/lib/currencies';
import { toMinor } from '@/lib/money';
import { evaluate } from '@/lib/calc';
import { ACCOUNT_TYPES } from '@/lib/defaults';
import { AccountType } from '@/lib/types';
import { Button, Field, Input, Select } from './ui';
import { useToast } from './toast';

export function Onboarding() {
  const { actions } = useStore();
  const { notify } = useToast();
  const [currency, setCurrency] = useState('KWD');
  const [name, setName] = useState('Cash');
  const [type, setType] = useState<AccountType>('cash');
  const [balance, setBalance] = useState('0');
  const [busy, setBusy] = useState(false);

  const go = () => {
    const v = evaluate(balance);
    if (v === null) return notify('Enter a valid starting balance.', 'error');
    setBusy(true);
    const t = ACCOUNT_TYPES.find((x) => x.value === type)!;
    const ok = actions.completeOnboarding({
      baseCurrency: currency,
      account: { name, type, currency, initialBalance: toMinor(v, currency), color: '#4a5fc1', icon: t.icon },
    });
    if (!ok) setBusy(false);
  };

  return (
    <main className="px-6 py-10">
      <h1 className="text-2xl font-bold">Welcome 👋</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Set up your main currency and first account. Categories are preloaded and editable later.</p>
      <Field label="Main currency" hint="Totals and reports are shown in this currency.">
        <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}
        </Select>
      </Field>
      <Field label="First account name"><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Account type">
        <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
          {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.icon} {t.label}</option>)}
        </Select>
      </Field>
      <Field label="Current balance"><Input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} /></Field>
      <Button size="lg" className="mt-2 w-full" onClick={go} disabled={busy}>{busy ? 'Setting up…' : 'Get started'}</Button>
    </main>
  );
}
