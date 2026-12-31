'use client';

import { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '@/data/store';
import { addDaysStr, periodLabel, PeriodKind, PeriodSpec, periodRange, Range, shiftPeriod, todayStr } from '@/lib/dates';
import { Button, Field, IconButton, Input, Sheet } from './ui';

interface PeriodApi {
  spec: PeriodSpec;
  range: Range | null;
  label: string;
  set(spec: PeriodSpec): void;
  shift(dir: 1 | -1): void;
}

const Ctx = createContext<PeriodApi | null>(null);

export function PeriodProvider({ children }: { children: ReactNode }) {
  const { db } = useStore();
  const [spec, setSpec] = useState<PeriodSpec>(() => ({ kind: 'month', anchor: todayStr() }));
  const opts = useMemo(() => ({ weekStart: db.settings.weekStart, monthStartDay: db.settings.monthStartDay }), [db.settings.weekStart, db.settings.monthStartDay]);
  const api = useMemo<PeriodApi>(() => ({
    spec,
    range: periodRange(spec, opts),
    label: periodLabel(spec, opts),
    set: setSpec,
    shift: (dir) => setSpec((s) => shiftPeriod(s, dir, opts)),
  }), [spec, opts]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function usePeriod(): PeriodApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePeriod must be used inside <PeriodProvider>');
  return v;
}

const KINDS: { value: PeriodKind; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
  { value: 'all', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
];

const PRESETS: { label: string; days: number }[] = [
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 90 days', days: 90 },
];

export function PeriodBar() {
  const p = usePeriod();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(p.range?.from ?? todayStr());
  const [to, setTo] = useState(p.range?.to ?? todayStr());
  const canShift = p.spec.kind !== 'all';

  const pick = (kind: PeriodKind) => {
    if (kind === 'custom') {
      setFrom(p.range?.from ?? todayStr());
      setTo(p.range?.to ?? todayStr());
      p.set({ kind, anchor: p.range?.from ?? todayStr(), from: p.range?.from ?? todayStr(), to: p.range?.to ?? todayStr() });
    } else {
      p.set({ kind, anchor: p.spec.anchor });
      setOpen(false);
    }
  };

  const preset = (days: number) => {
    const end = todayStr();
    const start = addDaysStr(end, -(days - 1));
    p.set({ kind: 'custom', anchor: start, from: start, to: end });
    setFrom(start); setTo(end);
    setOpen(false);
  };

  return (
    <div className="glass flex items-center justify-between rounded-2xl p-2">
      <IconButton label="Previous period" onClick={() => p.shift(-1)} disabled={!canShift}><ChevronLeft size={24} /></IconButton>
      <button type="button" onClick={() => setOpen(true)} className="h-10 rounded-xl px-4 text-body font-semibold transition duration-200 hover:bg-soft" aria-haspopup="dialog">
        {p.label}
      </button>
      <IconButton label="Next period" onClick={() => p.shift(1)} disabled={!canShift}><ChevronRight size={24} /></IconButton>

      <Sheet open={open} onClose={() => setOpen(false)} title="Time period" footer={p.spec.kind === 'custom' ? <Button className="w-full" onClick={() => setOpen(false)}>Done</Button> : undefined}>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <Button key={k.value} variant={p.spec.kind === k.value ? 'primary' : 'soft'} onClick={() => pick(k.value)}>{k.label}</Button>
          ))}
        </div>
        <p className="mb-2 mt-6 px-2 text-caption font-semibold text-muted">Quick ranges</p>
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((x) => <Button key={x.days} variant="outline" size="sm" onClick={() => preset(x.days)}>{x.label}</Button>)}
        </div>
        <div className="mt-2">
          <Button variant="outline" className="w-full" onClick={() => { p.set({ kind: 'month', anchor: todayStr() }); setOpen(false); }}>Back to this month</Button>
        </div>
        {p.spec.kind === 'custom' && (
          <div className="mt-6 grid grid-cols-2 gap-4">
            <Field label="From">
              <Input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); if (e.target.value) p.set({ kind: 'custom', anchor: e.target.value, from: e.target.value, to }); }} />
            </Field>
            <Field label="To">
              <Input type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); if (e.target.value) p.set({ kind: 'custom', anchor: from, from, to: e.target.value }); }} />
            </Field>
          </div>
        )}
      </Sheet>
    </div>
  );
}
