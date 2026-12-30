'use client';

import { createContext, ReactNode, useContext, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '@/data/store';
import { periodLabel, PeriodKind, PeriodSpec, periodRange, Range, shiftPeriod, todayStr } from '@/lib/dates';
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

  return (
    <div className="flex items-center justify-between rounded-2xl border border-line bg-card px-1 py-1">
      <IconButton label="Previous period" onClick={() => p.shift(-1)} disabled={!canShift}><ChevronLeft size={20} /></IconButton>
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg px-3 py-1.5 text-sm font-bold hover:bg-soft" aria-haspopup="dialog">
        {p.label}
      </button>
      <IconButton label="Next period" onClick={() => p.shift(1)} disabled={!canShift}><ChevronRight size={20} /></IconButton>

      <Sheet open={open} onClose={() => setOpen(false)} title="Time period" footer={p.spec.kind === 'custom' ? <Button className="w-full" onClick={() => setOpen(false)}>Done</Button> : undefined}>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <Button key={k.value} variant={p.spec.kind === k.value ? 'primary' : 'soft'} onClick={() => pick(k.value)}>{k.label}</Button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => { p.set({ kind: 'month', anchor: todayStr() }); setOpen(false); }}>Jump to today</Button>
        </div>
        {p.spec.kind === 'custom' && (
          <div className="mt-4 grid grid-cols-2 gap-3">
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
