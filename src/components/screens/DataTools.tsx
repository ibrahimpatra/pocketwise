'use client';

import { ChangeEvent, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useStore } from '@/data/store';
import { exportBackup, parseBackup } from '@/lib/backup';
import { csvToImportPlan, ImportPlan, recordsToCSV } from '@/lib/csv';
import { todayStr } from '@/lib/dates';
import { useToast } from '../toast';
import { Button, Card, SectionTitle, useConfirm } from '../ui';

function download(name: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataScreen() {
  const { db, actions } = useStore();
  const { notify } = useToast();
  const confirm = useConfirm();
  const csvInput = useRef<HTMLInputElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);

  const readFile = (e: ChangeEvent<HTMLInputElement>, cb: (text: string) => void) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) return notify('File is too large (max 20 MB).', 'error');
    const r = new FileReader();
    r.onload = () => cb(String(r.result ?? ''));
    r.onerror = () => notify('Could not read the file.', 'error');
    r.readAsText(f);
  };

  const onCsv = (e: ChangeEvent<HTMLInputElement>) => readFile(e, (text) => setPlan(csvToImportPlan(text, db, db.settings.baseCurrency)));

  const applyPlan = () => {
    if (!plan || plan.records.length === 0) return;
    if (actions.importData(plan)) { notify(`Imported ${plan.records.length} records`, 'success'); setPlan(null); }
  };

  const onJson = (e: ChangeEvent<HTMLInputElement>) => readFile(e, async (text) => {
    const res = parseBackup(text);
    if ('error' in res) return notify(res.error, 'error');
    const ok = await confirm({
      title: 'Restore this backup?',
      message: `This replaces ALL current data with ${res.db.accounts.length} accounts and ${res.db.records.length} records.${res.warnings.length ? `\n\n${res.warnings.join('\n')}` : ''}`,
      confirmLabel: 'Restore', danger: true,
    });
    if (ok && actions.replaceAll(res.db)) notify('Backup restored', 'success');
  });

  return (
    <div>
      <SectionTitle>Export</SectionTitle>
      <Card className="space-y-2">
        <Button variant="outline" className="w-full" onClick={() => download(`pocketwise-records-${todayStr()}.csv`, '\uFEFF' + recordsToCSV(db), 'text/csv;charset=utf-8')}><Download size={24} /> Records as CSV</Button>
        <Button variant="outline" className="w-full" onClick={() => download(`pocketwise-backup-${todayStr()}.json`, exportBackup(db), 'application/json')}><Download size={24} /> Full backup (JSON)</Button>
        <p className="text-caption text-muted">The JSON backup contains everything: accounts, categories, budgets, goals, debts and settings.</p>
      </Card>

      <SectionTitle>Import</SectionTitle>
      <Card className="space-y-2">
        <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={onCsv} />
        <input ref={jsonInput} type="file" accept=".json,application/json" hidden onChange={onJson} />
        <Button variant="outline" className="w-full" onClick={() => csvInput.current?.click()}><Upload size={24} /> Import records from CSV</Button>
        <Button variant="outline" className="w-full" onClick={() => jsonInput.current?.click()}><Upload size={24} /> Restore from backup</Button>
        <p className="text-caption text-muted">CSV needs columns: date, account, amount. Optional: type, currency, category, payee, note, labels. Unknown accounts and labels are created. Use “.” as the decimal point for 3-decimal currencies.</p>
      </Card>

      {plan && (
        <Card className="mt-4">
          <h3 className="font-bold">Import preview</h3>
          <ul className="mt-2 space-y-2 text-body">
            <li>{plan.records.length} records ready</li>
            {plan.newAccounts.length > 0 && <li>{plan.newAccounts.length} new account{plan.newAccounts.length > 1 ? 's' : ''}: {plan.newAccounts.map((a) => a.name).join(', ')}</li>}
            {plan.newLabels.length > 0 && <li>{plan.newLabels.length} new label{plan.newLabels.length > 1 ? 's' : ''}</li>}
            {plan.errors.length > 0 && <li className="font-semibold text-expense">{plan.errors.length} problem{plan.errors.length > 1 ? 's' : ''} (those rows are skipped)</li>}
          </ul>
          {plan.errors.length > 0 && <ul className="mt-2 max-h-32 overflow-y-auto rounded-lg bg-soft p-2 text-caption">{plan.errors.slice(0, 50).map((e, i) => <li key={i}>{e}</li>)}</ul>}
          <div className="mt-4 flex gap-2">
            <Button variant="soft" className="flex-1" onClick={() => setPlan(null)}>Cancel</Button>
            <Button className="flex-1" onClick={applyPlan} disabled={plan.records.length === 0}>Import</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
