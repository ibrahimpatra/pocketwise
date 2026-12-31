'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useStore } from '@/data/store';
import { PALETTE } from '@/lib/defaults';
import { uid } from '@/lib/id';
import { Label } from '@/lib/types';
import type { Nav } from '../App';
import { useToast } from '../toast';
import { Button, Card, ColorPicker, Empty, Field, Input, Sheet, useConfirm } from '../ui';

export function LabelsScreen({ nav }: { nav: Nav }) {
  const { db } = useStore();
  const [edit, setEdit] = useState<Label | 'new' | null>(null);
  const counts = new Map<string, number>();
  db.records.forEach((r) => r.labelIds.forEach((l) => counts.set(l, (counts.get(l) ?? 0) + 1)));
  const sorted = [...db.labels].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      {sorted.length === 0 && <Empty icon="tag" title="No labels" hint="Labels let you tag records across categories, like “trip” or “work”." />}
      <Card className="divide-y divide-line p-0">
        {sorted.map((l) => (
          <div key={l.id} className="flex items-center gap-2 pr-2">
            <button type="button" className="flex min-w-0 flex-1 items-center gap-4 px-4 py-4 text-left" onClick={() => nav.openRecords({ labelId: l.id })}>
              <span className="h-4 w-4 rounded-full" style={{ background: l.color }} /><span className="truncate font-semibold">{l.name}</span>
              <span className="ml-auto text-caption text-muted">{counts.get(l.id) ?? 0}</span>
            </button>
            <button type="button" className="px-2 text-caption font-semibold text-primary" onClick={() => setEdit(l)}>Edit</button>
          </div>
        ))}
      </Card>
      <Button className="mt-4 w-full" variant="outline" onClick={() => setEdit('new')}><Plus size={24} /> Add label</Button>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'New label' : 'Edit label'}>
        {edit && <LabelForm key={edit === 'new' ? 'new' : edit.id} value={edit} onClose={() => setEdit(null)} />}
      </Sheet>
    </div>
  );
}

function LabelForm({ value, onClose }: { value: Label | 'new'; onClose: () => void }) {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const ex = value === 'new' ? null : value;
  const [name, setName] = useState(ex?.name ?? '');
  const [color, setColor] = useState(ex?.color ?? PALETTE[db.labels.length % PALETTE.length]);

  const save = () => {
    const n = name.trim();
    if (db.labels.some((l) => l.id !== ex?.id && l.name.toLowerCase() === n.toLowerCase())) return notify('A label with this name already exists.', 'error');
    if (actions.saveLabel({ id: ex?.id ?? uid(), name: n, color })) { notify('Label saved', 'success'); onClose(); }
  };

  return (
    <div>
      <Field label="Name"><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Color"><ColorPicker value={color} onChange={setColor} /></Field>
      <div className="flex gap-2">
        {ex && <Button variant="soft" onClick={async () => { if (await confirm({ title: `Delete "${ex.name}"?`, message: 'It is removed from all records, budgets and planned payments.', confirmLabel: 'Delete', danger: true }) && actions.deleteLabel(ex.id)) { notify('Label deleted'); onClose(); } }}><span className="text-expense">Delete</span></Button>}
        <Button className="flex-1" size="lg" onClick={save}>Save</Button>
      </div>
    </div>
  );
}
