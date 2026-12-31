'use client';

import {
  ButtonHTMLAttributes, createContext, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes,
  useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
} from 'react';
import { Check, X } from 'lucide-react';
import { PALETTE } from '@/lib/defaults';
import { AppIcon, ICON_KEYS } from './icons';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

// ---------- buttons ----------

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'outline';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-primary-fg shadow-[0_8px_24px_-8px_var(--glow)] hover:brightness-110',
  soft: 'bg-soft text-fg hover:bg-line',
  ghost: 'text-primary hover:bg-soft',
  danger: 'bg-expense text-white hover:brightness-110',
  outline: 'glass text-fg hover:bg-soft',
};

export function Button({
  variant = 'primary', size = 'md', className, ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition duration-200 active:scale-[0.98] disabled:opacity-50',
        size === 'sm' ? 'h-8 px-4 text-caption' : size === 'lg' ? 'h-14 px-8 text-body' : 'h-12 px-6 text-body',
        VARIANTS[variant], className,
      )}
    />
  );
}

export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...p}
      className={cx('inline-flex h-10 w-10 items-center justify-center rounded-full text-fg transition duration-200 hover:bg-soft active:scale-95 disabled:opacity-40', className)}
    />
  );
}

// ---------- surfaces ----------

export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cx('glass rounded-3xl p-4', className)}>{children}</div>;
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-2 mt-8 flex items-center justify-between px-2', className)}>
      <h2 className="text-body font-bold">{children}</h2>
      {action}
    </div>
  );
}

export function Empty({ icon = 'archive', title, hint, action }: { icon?: string; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary"><AppIcon name={icon} size={32} /></span>
      <p className="mt-2 text-body font-bold">{title}</p>
      {hint && <p className="max-w-xs text-caption text-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ProgressBar({ pct, color, marker }: { pct: number; color: string; marker?: number }) {
  const w = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${w}%`, background: color }} />
      {marker !== undefined && <div className="absolute top-0 h-full w-0.5 bg-fg/40" style={{ left: `${Math.min(100, Math.max(0, marker))}%` }} />}
    </div>
  );
}

// ---------- sheet (bottom sheet on phones, centered dialog on larger screens) ----------

export function Sheet({
  open, onClose, title, children, footer, tall,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; tall?: boolean }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-8" role="presentation">
      <div className="anim-fade absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cx(
          'glass-strong anim-sheet relative flex w-full max-w-md flex-col rounded-t-[32px] md:rounded-[32px]',
          tall ? 'h-[94dvh] md:h-[88dvh]' : 'max-h-[92dvh] md:max-h-[88dvh]',
        )}
      >
        <div className="mx-auto mt-2 h-2 w-8 rounded-full bg-line md:hidden" aria-hidden />
        <div className="flex items-center justify-between px-6 pb-2 pt-4">
          <h2 id={titleId} className="text-title font-bold">{title}</h2>
          <IconButton label="Close" onClick={onClose} className="bg-soft"><X size={24} /></IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-2">{children}</div>
        {footer && <div className="border-t border-line px-6 pb-[max(env(safe-area-inset-bottom),1rem)] pt-4">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- form controls ----------

const inputCls = 'w-full h-12 rounded-2xl border border-line bg-card/60 px-4 text-body outline-none transition duration-200 focus:border-primary focus:ring-4 focus:ring-primary/15 placeholder:text-muted/70';

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-2 block px-2 text-caption font-semibold text-muted">{label}</label>
      <FieldIdContext.Provider value={id}>{children}</FieldIdContext.Provider>
      {hint && !error && <p className="mt-2 px-2 text-caption text-muted">{hint}</p>}
      {error && <p role="alert" className="mt-2 px-2 text-caption font-medium text-expense">{error}</p>}
    </div>
  );
}
const FieldIdContext = createContext<string | undefined>(undefined);

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  const id = useContext(FieldIdContext);
  return <input id={id} {...p} className={cx(inputCls, p.className)} />;
}
export function Textarea(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useContext(FieldIdContext);
  return <textarea id={id} rows={2} {...p} className={cx(inputCls, 'h-auto resize-none py-4', p.className)} />;
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useContext(FieldIdContext);
  return <select id={id} {...p} className={cx(inputCls, 'appearance-auto', p.className)} />;
}

export function Segmented<T extends string>({
  value, options, onChange, className,
}: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cx('flex rounded-2xl bg-soft p-2', className)}>
      {options.map((o) => (
        <button
          key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}
          className={cx('h-8 flex-1 rounded-xl px-2 text-caption font-semibold transition duration-200', o.value === value ? 'glass-strong text-fg' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="glass mb-4 flex w-full items-center justify-between gap-4 rounded-2xl p-4 text-left"
    >
      <span className="min-w-0">
        <span className="block text-body font-semibold">{label}</span>
        {hint && <span className="block text-caption text-muted">{hint}</span>}
      </span>
      <span className={cx('relative h-8 w-14 shrink-0 rounded-full transition duration-200', checked ? 'bg-primary' : 'bg-soft')}>
        <span className={cx('absolute top-2 h-6 w-6 rounded-full bg-white shadow transition-all duration-200', checked ? 'left-8' : 'left-2')} />
      </span>
    </button>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
      {PALETTE.map((c) => (
        <button
          key={c} type="button" role="radio" aria-checked={c === value} aria-label={c} onClick={() => onChange(c)}
          className={cx('flex h-10 w-10 items-center justify-center rounded-full text-white transition duration-200', c === value && 'ring-2 ring-fg ring-offset-2 ring-offset-bg')}
          style={{ background: c }}
        >{c === value && <Check size={16} strokeWidth={3} />}</button>
      ))}
    </div>
  );
}

export function IconPicker({ value, onChange, color = '#5b4bf0' }: { value: string; onChange: (v: string) => void; color?: string }) {
  return (
    <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Icon">
      {ICON_KEYS.map((k) => (
        <button
          key={k} type="button" role="radio" aria-checked={k === value} aria-label={`Icon ${k}`} onClick={() => onChange(k)}
          className={cx('flex h-12 items-center justify-center rounded-2xl transition duration-200', k === value ? 'text-white' : 'bg-soft text-muted hover:text-fg')}
          style={k === value ? { background: color } : undefined}
        ><AppIcon name={k} size={24} /></button>
      ))}
    </div>
  );
}

/** Solid colored circle with a white icon. Sizes follow the 8px grid (32, 40, 48, 56). */
export function Avatar({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
      style={{ width: size, height: size, background: color }}
    ><AppIcon name={icon} size={size >= 56 ? 32 : size >= 40 ? 24 : 16} /></span>
  );
}

export function Chip({ children, color, onClick, active }: { children: ReactNode; color?: string; onClick?: () => void; active?: boolean }) {
  const cls = cx('inline-flex h-8 items-center gap-2 rounded-full px-4 text-caption font-semibold transition duration-200', active ? 'bg-primary text-primary-fg' : 'bg-soft text-fg');
  const style = color && !active ? { background: `${color}22`, color } : undefined;
  return onClick
    ? <button type="button" onClick={onClick} className={cls} style={style} aria-pressed={active}>{children}</button>
    : <span className={cls} style={style}>{children}</span>;
}

// ---------- confirm dialog ----------

interface ConfirmOpts { title: string; message?: string; confirmLabel?: string; danger?: boolean }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(() => Promise.resolve(false));

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Sheet
        open={!!state} onClose={() => close(false)} title={state?.title ?? ''}
        footer={
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" onClick={() => close(false)}>Cancel</Button>
            <Button variant={state?.danger ? 'danger' : 'primary'} className="flex-1" onClick={() => close(true)}>{state?.confirmLabel ?? 'Confirm'}</Button>
          </div>
        }
      >
        {state?.message && <p className="whitespace-pre-line pb-2 text-body text-muted">{state.message}</p>}
      </Sheet>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

export function useDisclosure(initial = false) {
  const [open, setOpen] = useState(initial);
  return useMemo(() => ({ open, show: () => setOpen(true), hide: () => setOpen(false), set: setOpen }), [open]);
}

export function useAutoFocus<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => { if (active) ref.current?.focus(); }, [active]);
  return ref;
}
