import { COLLECTIONS, Col, Settings } from '@/lib/types';
import { Backend, clean, Entity, Op, Snapshot } from './backend';

const KEY = 'pocketwise:v1:data';

interface Stored {
  cols: Record<Col, Entity[]>;
  settings: Settings | null;
}

function empty(): Stored {
  return {
    cols: Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Record<Col, Entity[]>,
    settings: null,
  };
}

function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<Stored>;
    const base = empty();
    for (const c of COLLECTIONS) if (Array.isArray(parsed.cols?.[c])) base.cols[c] = parsed.cols![c];
    base.settings = parsed.settings ?? null;
    return base;
  } catch {
    return empty();
  }
}

export function createLocalBackend(): Backend {
  let data = load();
  const listeners = new Set<(s: Snapshot) => void>();

  const emitAll = (cb: (s: Snapshot) => void) => {
    for (const col of COLLECTIONS) cb({ col, items: data.cols[col] });
    cb({ col: 'settings', settings: data.settings });
  };

  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      throw new Error('Could not save to browser storage (is it full or disabled?)');
    }
  };

  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    data = load();
    listeners.forEach(emitAll);
  };

  return {
    kind: 'local',
    subscribe(onSnapshot) {
      listeners.add(onSnapshot);
      if (listeners.size === 1) window.addEventListener('storage', onStorage);
      emitAll(onSnapshot);
      return () => {
        listeners.delete(onSnapshot);
        if (listeners.size === 0) window.removeEventListener('storage', onStorage);
      };
    },
    async commit(ops: Op[]) {
      const next: Stored = { cols: { ...data.cols }, settings: data.settings };
      const touched = new Set<Col | 'settings'>();
      for (const op of ops) {
        if (op.t === 'settings') {
          next.settings = clean(op.value);
          touched.add('settings');
        } else if (op.t === 'put') {
          const list = next.cols[op.col].slice();
          const i = list.findIndex((x) => x.id === op.item.id);
          const item = clean(op.item);
          if (i >= 0) list[i] = item;
          else list.push(item);
          next.cols[op.col] = list;
          touched.add(op.col);
        } else {
          next.cols[op.col] = next.cols[op.col].filter((x) => x.id !== op.id);
          touched.add(op.col);
        }
      }
      const prev = data;
      data = next;
      try {
        persist();
      } catch (e) {
        data = prev; // keep memory and disk consistent
        throw e;
      }
      listeners.forEach((cb) => {
        for (const t of touched) {
          if (t === 'settings') cb({ col: 'settings', settings: data.settings });
          else cb({ col: t, items: data.cols[t] });
        }
      });
    },
  };
}
