'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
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
      account: { name, type, currency, initialBalance: toMinor(v, currency), color: '#5b4bf0', icon: t.icon },
    });
    if (!ok) setBusy(false);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
      <div className="mb-8">
        <span className="glow mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary text-primary-fg"><Sparkles size={32} /></span>
        <h1 className="text-display font-bold">Let&apos;s set you up</h1>
        <p className="text-body text-muted">Pick your main currency and create your first account. Categories come preloaded and you can edit them anytime.</p>
      </div>
      <div>
        <div className="glass-strong rounded-3xl p-6">
          <Field label="Main currency" hint="Totals and reports are shown in this currency.">
            <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} – {c.name}</option>)}
            </Select>
          </Field>
          <Field label="First account name"><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Account type">
            <Select value={type} onChange={(e) => setType(e.target.value as AccountType)}>
              {ACCOUNT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </Field>
          <Field label="Current balance"><Input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} /></Field>
          <Button size="lg" className="mt-2 w-full" onClick={go} disabled={busy}>{busy ? 'Setting up…' : 'Get started'}</Button>
        </div>
      </div>
    </main>
  );
}
