'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { useStore } from '@/data/store';
import { uid } from '@/lib/id';
import { Category, CategoryKind, MISSING_CATEGORY_ID } from '@/lib/types';
import { CatAvatar } from '../pickers';
import { useToast } from '../toast';
import { Button, Card, ColorPicker, IconPicker, Field, Input, Segmented, Select, Sheet, useConfirm } from '../ui';

export function CategoriesScreen() {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [edit, setEdit] = useState<Category | { newParent: string | null } | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const sorted = [...db.categories].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  const show = (c: Category) => c.kind === 'both' || c.kind === kind;
  const parents = sorted.filter((c) => !c.parentId && show(c));

  return (
    <div>
      <Segmented value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
      <Card className="mt-4 divide-y divide-line p-0">
        {parents.map((p) => {
          const kids = sorted.filter((c) => c.parentId === p.id);
          const isCollapsed = collapsed.has(p.id);
          return (
            <div key={p.id}>
              <div className="flex items-center gap-2 pr-2">
                <button type="button" aria-label={isCollapsed ? 'Expand' : 'Collapse'} className="p-4 text-muted" onClick={() => setCollapsed((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}>
                  {kids.length ? (isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />) : <span className="inline-block w-4" />}
                </button>
                <button type="button" className="flex min-w-0 flex-1 items-center gap-4 py-2 text-left" onClick={() => setEdit(p)}>
                  <CatAvatar cat={p} size={40} /><span className="truncate font-semibold">{p.name}</span>
                </button>
                <button type="button" aria-label={`Add subcategory to ${p.name}`} className="rounded-full p-2 text-primary" onClick={() => setEdit({ newParent: p.id })}><Plus size={24} /></button>
              </div>
              {!isCollapsed && kids.map((k) => (
                <button key={k.id} type="button" className="flex w-full items-center gap-4 py-2 pl-14 pr-4 text-left" onClick={() => setEdit(k)}>
                  <CatAvatar cat={k} size={32} /><span className="truncate">{k.name}</span>
                </button>
              ))}
            </div>
          );
        })}
      </Card>
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit({ newParent: null })}><Plus size={24} /> Add category</Button>
      <Button className="mt-2 w-full" variant="ghost" onClick={() => { if (actions.resetCategories()) notify('Missing default categories restored', 'success'); }}>Restore missing defaults</Button>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && 'id' in edit ? 'Edit category' : 'New category'} tall>
        {edit && <CategoryForm key={'id' in edit ? edit.id : `new-${edit.newParent}`} value={edit} kindHint={kind} onClose={() => setEdit(null)} />}
      </Sheet>
    </div>
  );
}

function CategoryForm({ value, kindHint, onClose }: { value: Category | { newParent: string | null }; kindHint: 'expense' | 'income'; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const ex = 'id' in value ? value : null;
  const parentOf = ex ? ex.parentId : (value as { newParent: string | null }).newParent;
  const parent = parentOf ? db.categories.find((c) => c.id === parentOf) : null;
  const [name, setName] = useState(ex?.name ?? '');
  const [color, setColor] = useState(ex?.color ?? parent?.color ?? '#4a5fc1');
  const [icon, setIcon] = useState(ex?.icon ?? 'tag');
  const [kind, setKind] = useState<CategoryKind>(ex?.kind ?? parent?.kind ?? kindHint);
  const [parentId, setParentId] = useState<string | null>(parentOf ?? null);
  const hasKids = ex ? db.categories.some((c) => c.parentId === ex.id) : false;
  const system = ex?.system;
  const parentOptions = db.categories.filter((c) => !c.parentId && c.id !== ex?.id);

  const save = () => {
    const c: Category = {
      id: ex?.id ?? uid(), name, parentId: system ? ex!.parentId : parentId, kind, color, icon,
      order: ex?.order ?? db.categories.reduce((m, x) => Math.max(m, x.order), 0) + 1, system: ex?.system,
    };
    if (actions.saveCategory(c)) { notify('Category saved', 'success'); onClose(); }
  };

  const remove = async () => {
    if (!ex) return;
    const used = db.records.filter((r) => r.categoryId === ex.id).length;
    const ok = await confirm({
      title: `Delete "${ex.name}"?`,
      message: `${hasKids ? 'Its subcategories are deleted too. ' : ''}Records using ${hasKids ? 'them' : 'it'} (${used}${hasKids ? '+' : ''}) move to ${ex.parentId ? 'the parent category' : '"Missing category"'}.`,
      confirmLabel: 'Delete', danger: true,
    });
    if (ok && actions.deleteCategory(ex.id)) { notify('Category deleted'); onClose(); }
  };

  return (
    <div>
      <Field label="Name"><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
      {!system && (
        <Field label="Parent category" hint={hasKids ? 'A category with subcategories cannot move under another.' : undefined}>
          <Select value={parentId ?? ''} disabled={hasKids} onChange={(e) => { const id = e.target.value || null; setParentId(id); const p = db.categories.find((c) => c.id === id); if (p) { setKind(p.kind); } }}>
            <option value="">None (top level)</option>
            {parentOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
      )}
      {!parentId && !system && (
        <Field label="Used for"><Select value={kind} onChange={(e) => setKind(e.target.value as CategoryKind)}><option value="expense">Expenses</option><option value="income">Income</option><option value="both">Both</option></Select></Field>
      )}
      <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
      <Field label="Icon"><IconPicker value={icon} onChange={setIcon} color={color} /></Field>
      <div className="flex gap-2">
        {ex && ex.id !== MISSING_CATEGORY_ID && !system && <Button variant="soft" onClick={remove}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
    </div>
  );
}
