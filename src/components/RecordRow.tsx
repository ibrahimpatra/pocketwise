'use client';

import { ArrowRightLeft } from 'lucide-react';
import { useFmt, useStore } from '@/data/store';
import { Rec } from '@/lib/types';
import { CatAvatar, categoryName } from './pickers';
import { Avatar, cx } from './ui';

export function RecordRow({ rec, onClick }: { rec: Rec; onClick?: () => void }) {
  const { ctx } = useStore();
  const fmt = useFmt();
  const acc = ctx.accounts.get(rec.accountId);
  const to = rec.toAccountId ? ctx.accounts.get(rec.toAccountId) : undefined;
  const cat = rec.categoryId ? ctx.categories.get(rec.categoryId) : undefined;
  const cur = acc?.currency ?? fmt.base;
  const title = rec.type === 'transfer'
    ? `${acc?.name ?? '?'} → ${to?.name ?? '?'}`
    : categoryName(cat, ctx.categories);
  const sub = [rec.type === 'transfer' ? null : acc?.name, rec.payee, rec.note].filter(Boolean).join(' · ');
  const labels = rec.labelIds.map((id) => ctx.labels.get(id)).filter(Boolean);

  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
      {rec.type === 'transfer'
        ? <Avatar icon="🔁" color="#6b7a8f" />
        : <CatAvatar cat={cat} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
        {labels.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1">
            {labels.map((l) => <span key={l!.id} className="rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ background: `${l!.color}26`, color: l!.color }}>{l!.name}</span>)}
          </span>
        )}
      </span>
      <span className="shrink-0 text-right">
        <span className={cx('tabular block font-bold', rec.type === 'income' ? 'text-income' : rec.type === 'expense' ? 'text-expense' : 'text-fg')}>
          {rec.type === 'transfer' && <ArrowRightLeft size={12} className="mr-1 inline" aria-hidden />}
          {fmt.money(rec.type === 'expense' ? -rec.amount : rec.amount, cur)}
        </span>
        {rec.type === 'transfer' && to && to.currency !== cur && rec.toAmount && (
          <span className="tabular block text-xs text-muted">→ {fmt.money(rec.toAmount, to.currency)}</span>
        )}
        {rec.state === 'uncleared' && <span className="block text-[10px] font-semibold text-warn">Uncleared</span>}
      </span>
    </button>
  );
}
