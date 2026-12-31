'use client';

import { createContext, ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';

type Kind = 'info' | 'error' | 'success';
interface ToastItem { id: number; msg: string; kind: Kind }
interface ToastApi { notify(msg: string, kind?: Kind): void }

const Ctx = createContext<ToastApi>({ notify: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);

  const notify = useCallback((msg: string, kind: Kind = 'info') => {
    const id = next.current++;
    setItems((cur) => [...cur.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 2800);
  }, []);

  const api = useMemo(() => ({ notify }), [notify]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[100] flex flex-col items-center gap-2 px-4 md:inset-x-auto md:bottom-8 md:right-8 md:items-end" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto max-w-sm rounded-2xl px-4 py-2 text-body font-medium text-white shadow-lg backdrop-blur-md ${
              t.kind === 'error' ? 'bg-expense/95' : t.kind === 'success' ? 'bg-income/95' : 'bg-slate-800/90'
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
