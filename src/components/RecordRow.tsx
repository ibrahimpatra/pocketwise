'use client';

import { ArrowRight } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { Rec } from '@/lib/types';
import { CatAvatar } from './pickers';
import { Avatar, cx } from './ui';

export function RecordRow({ rec, onClick }: { rec: Rec; onClick?: () => void }) {
  const { ctx } = useStore();
  const fmt = useFmt();
  const acc = ctx.accounts.get(rec.accountId);
  const to = rec.toAccountId ? ctx.accounts.get(rec.toAccountId) : undefined;
  const cat = rec.categoryId ? ctx.categories.get(rec.categoryId) : undefined;
  const cur = acc?.currency ?? fmt.base;
  const isTransfer = rec.type === 'transfer';
  const sub = [isTransfer ? null : acc?.name, rec.payee, rec.note].filter(Boolean).join(' · ');
  const labels = rec.labelIds.map((id) => ctx.labels.get(id)).filter(Boolean);

  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-4 px-4 py-4 text-left">
      {isTransfer ? <Avatar icon="transfer" color="#64748b" size={48} /> : <CatAvatar cat={cat} size={48} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-bold">
          {isTransfer
            ? <span className="flex items-center gap-2"><span className="truncate">{acc?.name ?? '?'}</span><ArrowRight size={16} className="shrink-0 text-muted" aria-label="to" /><span className="truncate">{to?.name ?? '?'}</span></span>
            : cat?.name ?? 'Missing category'}
        </span>
        {sub && <span className="mt-0 block truncate text-caption text-muted">{sub}</span>}
        {labels.length > 0 && (
          <span className="mt-2 flex flex-wrap gap-2">
            {labels.map((l) => <span key={l!.id} className="rounded-full px-2 py-0 text-caption font-bold" style={{ background: `${l!.color}22`, color: l!.color }}>{l!.name}</span>)}
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className={cx('tabular block text-body font-bold', rec.type === 'income' ? 'text-income' : rec.type === 'expense' ? 'text-expense' : 'text-fg')}>
          {fmt.money(rec.type === 'expense' ? -rec.amount : rec.amount, cur)}
        </span>
        {isTransfer && to && to.currency !== cur && rec.toAmount && (
          <span className="tabular flex items-center justify-end gap-2 text-caption text-muted"><ArrowRight size={16} aria-hidden />{fmt.money(rec.toAmount, to.currency)}</span>
        )}
        {rec.state === 'uncleared' && <span className="block text-caption font-bold text-warn">Uncleared</span>}
      </span>
    </button>
  );
}
