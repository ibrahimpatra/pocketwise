'use client';

import { ReactNode, useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { useStore } from '@/data/store';
import { uid } from '@/lib/id';
import { Account, Category, CategoryKind, Label, MISSING_CATEGORY_ID } from '@/lib/types';
import { PALETTE } from '@/lib/defaults';
import { Avatar, Button, Chip, cx, Input, Sheet } from './ui';

// ---------- small display helpers ----------

export function CatAvatar({ cat, size = 40 }: { cat?: Category | null; size?: number }) {
  return <Avatar icon={cat?.icon ?? 'help'} color={cat?.color ?? '#8a8f98'} size={size} />;
}

export function categoryName(cat: Category | undefined, all: Map<string, Category>): string {
  if (!cat) return 'Missing category';
  const p = cat.parentId ? all.get(cat.parentId) : undefined;
  return p ? `${p.name} › ${cat.name}` : cat.name;
}

/** A tappable field that looks like an input and opens a picker. */
export function PickerButton({
  icon, label, placeholder, onClick, disabled,
}: { icon?: ReactNode; label?: string; placeholder: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button" onClick={onClick} disabled={disabled}
      className="flex w-full items-center gap-4 rounded-xl border border-line bg-card px-4 py-2 text-left disabled:opacity-60"
    >
      {icon}
      <span className={cx('min-w-0 flex-1 truncate text-body', !label && 'text-muted')}>{label || placeholder}</span>
      <ChevronDown size={24} className="shrink-0 text-muted" />
    </button>
  );
}

// ---------- accounts ----------

export function AccountSheet({
  open, onClose, value, onPick, excludeId, title = 'Choose account', includeArchived,
}: {
  open: boolean; onClose: () => void; value?: string; onPick: (a: Account) => void;
  excludeId?: string; title?: string; includeArchived?: boolean;
}) {
  const { db } = useStore();
  const list = db.accounts
    .filter((a) => (includeArchived || !a.archived || a.id === value) && a.id !== excludeId)
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {list.length === 0 && <p className="py-6 text-center text-caption text-muted">No accounts available.</p>}
      <ul className="space-y-2">
        {list.map((a) => (
          <li key={a.id}>
            <button
              type="button" onClick={() => { onPick(a); onClose(); }}
              className={cx('flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left', a.id === value ? 'border-primary' : 'border-line')}
            >
              <Avatar icon={a.icon} color={a.color} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{a.name}{a.archived ? ' (archived)' : ''}</span>
                <span className="block text-caption text-muted">{a.currency}</span>
              </span>
              {a.id === value && <Check size={24} className="text-primary" />}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function AccountField({
  value, onChange, excludeId, placeholder = 'Choose account', includeArchived,
}: { value?: string; onChange: (a: Account) => void; excludeId?: string; placeholder?: string; includeArchived?: boolean }) {
  const { db } = useStore();
  const [open, setOpen] = useState(false);
  const acc = db.accounts.find((a) => a.id === value);
  return (
    <>
      <PickerButton
        placeholder={placeholder} label={acc ? `${acc.name} · ${acc.currency}` : undefined}
        icon={acc ? <Avatar icon={acc.icon} color={acc.color} size={32} /> : undefined} onClick={() => setOpen(true)}
      />
      <AccountSheet open={open} onClose={() => setOpen(false)} value={value} onPick={onChange} excludeId={excludeId} includeArchived={includeArchived} />
    </>
  );
}

// ---------- categories ----------

function kindMatches(c: Category, kind: CategoryKind | 'any') {
  return kind === 'any' || c.kind === 'both' || c.kind === kind;
}

function useCategoryTree(kind: CategoryKind | 'any', query: string) {
  const { db } = useStore();
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...db.categories].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const parents = sorted.filter((c) => !c.parentId && kindMatches(c, kind));
    return parents
      .map((p) => {
        const kids = sorted.filter((c) => c.parentId === p.id && kindMatches(c, kind));
        const parentHit = !q || p.name.toLowerCase().includes(q);
        const shownKids = parentHit ? kids : kids.filter((k) => k.name.toLowerCase().includes(q));
        return { parent: p, kids: shownKids, show: parentHit || shownKids.length > 0 };
      })
      .filter((g) => g.show);
  }, [db.categories, kind, query]);
}

export function CategorySheet({
  open, onClose, kind, value, onPick,
}: { open: boolean; onClose: () => void; kind: CategoryKind | 'any'; value?: string | null; onPick: (c: Category) => void }) {
  const [q, setQ] = useState('');
  const tree = useCategoryTree(kind, q);
  const row = (c: Category, indent: boolean) => (
    <button
      key={c.id} type="button" onClick={() => { onPick(c); onClose(); setQ(''); }}
      className={cx('flex w-full items-center gap-4 rounded-xl px-4 py-2 text-left', indent && 'ml-6 w-[calc(100%-1.5rem)]', c.id === value ? 'bg-primary/15' : 'hover:bg-soft')}
    >
      <CatAvatar cat={c} size={indent ? 32 : 40} />
      <span className={cx('min-w-0 flex-1 truncate', !indent && 'font-semibold')}>{c.name}</span>
      {c.id === value && <Check size={24} className="text-primary" />}
    </button>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Choose category" tall>
      <div className="relative mb-4">
        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <Input placeholder="Search categories" value={q} onChange={(e) => setQ(e.target.value)} className="!pl-10" />
      </div>
      {tree.length === 0 && <p className="py-6 text-center text-caption text-muted">No categories found.</p>}
      {tree.map((g) => (
        <div key={g.parent.id} className="mb-2">
          {row(g.parent, false)}
          {g.kids.map((k) => row(k, true))}
        </div>
      ))}
    </Sheet>
  );
}

export function CategoryField({
  value, onChange, kind, placeholder = 'Select category',
}: { value?: string | null; onChange: (c: Category) => void; kind: CategoryKind | 'any'; placeholder?: string }) {
  const { db, ctx } = useStore();
  const [open, setOpen] = useState(false);
  const cat = value ? db.categories.find((c) => c.id === value) : undefined;
  return (
    <>
      <PickerButton
        placeholder={placeholder} label={cat ? categoryName(cat, ctx.categories) : undefined}
        icon={cat ? <CatAvatar cat={cat} size={32} /> : undefined} onClick={() => setOpen(true)}
      />
      <CategorySheet open={open} onClose={() => setOpen(false)} kind={kind} value={value} onPick={onChange} />
    </>
  );
}

/** Multi-select; selecting a parent implies all of its subcategories. */
export function CategoryMultiSheet({
  open, onClose, kind, values, onChange,
}: { open: boolean; onClose: () => void; kind: CategoryKind | 'any'; values: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState('');
  const tree = useCategoryTree(kind, q);
  const set = new Set(values);
  const toggle = (id: string) => onChange(set.has(id) ? values.filter((v) => v !== id) : [...values, id]);
  return (
    <Sheet
      open={open} onClose={onClose} title="Categories" tall
      footer={<div className="flex gap-2"><Button variant="soft" className="flex-1" onClick={() => onChange([])}>Clear</Button><Button className="flex-1" onClick={onClose}>Done</Button></div>}
    >
      <div className="relative mb-4">
        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <Input placeholder="Search categories" value={q} onChange={(e) => setQ(e.target.value)} className="!pl-10" />
      </div>
      {tree.map((g) => {
        const parentOn = set.has(g.parent.id);
        return (
          <div key={g.parent.id} className="mb-2">
            <button type="button" onClick={() => toggle(g.parent.id)} aria-pressed={parentOn} className="flex w-full items-center gap-4 rounded-xl px-4 py-2 text-left hover:bg-soft">
              <CatAvatar cat={g.parent} size={40} />
              <span className="min-w-0 flex-1 truncate font-semibold">{g.parent.name}</span>
              <Checkbox on={parentOn} />
            </button>
            {g.kids.map((k) => (
              <button
                key={k.id} type="button" disabled={parentOn} onClick={() => toggle(k.id)} aria-pressed={parentOn || set.has(k.id)}
                className="ml-6 flex w-[calc(100%-1.5rem)] items-center gap-4 rounded-xl px-4 py-2 text-left hover:bg-soft disabled:opacity-60"
              >
                <CatAvatar cat={k} size={32} />
                <span className="min-w-0 flex-1 truncate">{k.name}</span>
                <Checkbox on={parentOn || set.has(k.id)} />
              </button>
            ))}
          </div>
        );
      })}
    </Sheet>
  );
}

export function Checkbox({ on }: { on: boolean }) {
  return (
    <span className={cx('flex h-6 w-6 items-center justify-center rounded-md border-2', on ? 'border-primary bg-primary text-primary-fg' : 'border-line')}>
      {on && <Check size={16} strokeWidth={3} />}
    </span>
  );
}

// ---------- labels ----------

export function LabelSheet({
  open, onClose, values, onChange,
}: { open: boolean; onClose: () => void; values: string[]; onChange: (ids: string[]) => void }) {
  const { db, actions } = useStore();
  const [name, setName] = useState('');
  const set = new Set(values);
  const labels = [...db.labels].sort((a, b) => a.name.localeCompare(b.name));
  const add = () => {
    const n = name.trim();
    if (!n) return;
    const existing = db.labels.find((l) => l.name.toLowerCase() === n.toLowerCase());
    if (existing) { if (!set.has(existing.id)) onChange([...values, existing.id]); setName(''); return; }
    const label: Label = { id: uid(), name: n, color: PALETTE[db.labels.length % PALETTE.length] };
    if (actions.saveLabel(label)) { onChange([...values, label.id]); setName(''); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Labels" footer={<Button className="w-full" onClick={onClose}>Done</Button>}>
      <div className="mb-4 flex gap-2">
        <Input
          placeholder="New label" value={name} maxLength={40} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <Button onClick={add} disabled={!name.trim()} aria-label="Add label"><Plus size={24} /></Button>
      </div>
      {labels.length === 0 && <p className="py-4 text-center text-caption text-muted">No labels yet. Type a name above to create one.</p>}
      <div className="flex flex-wrap gap-2">
        {labels.map((l) => (
          <button
            key={l.id} type="button" aria-pressed={set.has(l.id)}
            onClick={() => onChange(set.has(l.id) ? values.filter((v) => v !== l.id) : [...values, l.id])}
            className={cx('rounded-full border-2 px-4 py-2 text-body font-semibold')}
            style={set.has(l.id) ? { background: l.color, borderColor: l.color, color: '#fff' } : { borderColor: `${l.color}66`, color: l.color }}
          >
            {l.name}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function LabelField({ values, onChange }: { values: string[]; onChange: (ids: string[]) => void }) {
  const { db } = useStore();
  const [open, setOpen] = useState(false);
  const chosen = values.map((id) => db.labels.find((l) => l.id === id)).filter(Boolean) as Label[];
  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)}
        className="flex min-h-[2.75rem] w-full flex-wrap items-center gap-2 rounded-xl border border-line bg-card px-4 py-2 text-left"
      >
        {chosen.length === 0 && <span className="text-muted">Add labels</span>}
        {chosen.map((l) => <Chip key={l.id} color={l.color}>{l.name}</Chip>)}
      </button>
      <LabelSheet open={open} onClose={() => setOpen(false)} values={values} onChange={onChange} />
    </>
  );
}

export { MISSING_CATEGORY_ID };
