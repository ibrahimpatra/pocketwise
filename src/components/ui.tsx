'use client';

import {
  ButtonHTMLAttributes, createContext, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes,
  useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
} from 'react';
import { X } from 'lucide-react';
import { EMOJIS, PALETTE } from '@/lib/defaults';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

// ---------- buttons ----------

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'outline';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-primary-fg hover:opacity-90',
  soft: 'bg-soft text-fg hover:opacity-80',
  ghost: 'text-primary hover:bg-soft',
  danger: 'bg-expense text-white hover:opacity-90',
  outline: 'border border-line text-fg hover:bg-soft',
};

export function Button({
  variant = 'primary', size = 'md', className, ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:opacity-50',
        size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-5 py-3.5 text-base' : 'px-4 py-2.5 text-sm',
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
      className={cx('inline-flex h-10 w-10 items-center justify-center rounded-full text-fg transition hover:bg-soft disabled:opacity-40', className)}
    />
  );
}

// ---------- surfaces ----------

export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cx('rounded-2xl border border-line bg-card p-4 shadow-sm', className)}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between px-1">
      <h2 className="text-xs font-bold uppercase tracking-wide text-muted">{children}</h2>
      {action}
    </div>
  );
}

export function Empty({ icon = '🗒️', title, hint, action }: { icon?: string; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <div className="text-4xl" aria-hidden>{icon}</div>
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-xs text-sm text-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ProgressBar({ pct, color, marker }: { pct: number; color: string; marker?: number }) {
  const w = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${w}%`, background: color }} />
      {marker !== undefined && <div className="absolute top-0 h-full w-0.5 bg-fg/50" style={{ left: `${Math.min(100, Math.max(0, marker))}%` }} />}
    </div>
  );
}

// ---------- sheet ----------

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
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="presentation">
      <div className="anim-fade absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cx('anim-sheet relative flex w-full max-w-md flex-col rounded-t-3xl bg-bg shadow-2xl', tall ? 'h-[94dvh]' : 'max-h-[92dvh]')}
      >
        <div className="flex items-center justify-between px-4 pb-1 pt-3">
          <h2 id={titleId} className="text-lg font-bold">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X size={20} /></IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">{children}</div>
        {footer && <div className="border-t border-line bg-bg px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- form controls ----------

const inputCls = 'w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-base outline-none transition focus:border-primary placeholder:text-muted/70';

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="mb-3.5">
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted">{label}</label>
      <FieldIdContext.Provider value={id}>{children}</FieldIdContext.Provider>
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-xs font-medium text-expense">{error}</p>}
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
  return <textarea id={id} rows={2} {...p} className={cx(inputCls, 'resize-none', p.className)} />;
}
export function Select(p: SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useContext(FieldIdContext);
  return <select id={id} {...p} className={cx(inputCls, 'appearance-auto', p.className)} />;
}

export function Segmented<T extends string>({
  value, options, onChange, className,
}: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cx('flex rounded-xl bg-soft p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}
          className={cx('flex-1 rounded-lg px-2 py-2 text-sm font-semibold transition', o.value === value ? 'bg-card text-fg shadow-sm' : 'text-muted')}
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
      className="mb-3.5 flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-card px-3.5 py-3 text-left"
    >
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-primary' : 'bg-soft')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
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
          className={cx('h-8 w-8 rounded-full border-2 transition', c === value ? 'border-fg scale-110' : 'border-transparent')}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

export function EmojiPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {EMOJIS.map((e) => (
          <button
            key={e} type="button" aria-label={`Icon ${e}`} aria-pressed={e === value} onClick={() => onChange(e)}
            className={cx('flex h-9 w-9 items-center justify-center rounded-lg text-xl', e === value ? 'bg-primary/20 ring-2 ring-primary' : 'bg-soft')}
          >{e}</button>
        ))}
      </div>
      <input
        aria-label="Custom emoji" placeholder="Or type any emoji" maxLength={8} value={EMOJIS.includes(value) ? '' : value}
        onChange={(e) => onChange(e.target.value.trim() ? Array.from(e.target.value.trim()).slice(0, 2).join('') : value)}
        className={cx(inputCls, 'mt-2 !py-2 text-sm')}
      />
    </div>
  );
}

export function Avatar({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `${color}26`, fontSize: size * 0.5 }}
      aria-hidden
    >{icon}</span>
  );
}

export function Chip({ children, color, onClick, active }: { children: ReactNode; color?: string; onClick?: () => void; active?: boolean }) {
  const cls = cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', active ? 'bg-primary text-primary-fg' : 'bg-soft text-fg');
  const style = color && !active ? { background: `${color}26`, color } : undefined;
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
        {state?.message && <p className="whitespace-pre-line pb-2 text-sm text-muted">{state.message}</p>}
      </Sheet>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

/** Click-outside-free simple hook: stable boolean state with open/close helpers. */
export function useDisclosure(initial = false) {
  const [open, setOpen] = useState(initial);
  return useMemo(() => ({ open, show: () => setOpen(true), hide: () => setOpen(false), set: setOpen }), [open]);
}

export function useAutoFocus<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => { if (active) ref.current?.focus(); }, [active]);
  return ref;
}
