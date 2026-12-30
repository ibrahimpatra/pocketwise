import type { Col, Settings } from '@/lib/types';

export interface Entity {
  id: string;
}

export type Op =
  | { t: 'put'; col: Col; item: Entity }
  | { t: 'del'; col: Col; id: string }
  | { t: 'settings'; value: Settings };

export type Snapshot =
  | { col: Col; items: Entity[] }
  | { col: 'settings'; settings: Settings | null };

/** Storage abstraction: Firestore for signed-in users, localStorage when Firebase isn't configured. */
export interface Backend {
  kind: 'firebase' | 'local';
  /** Emits current data immediately and on every change. Returns an unsubscribe function. */
  subscribe(onSnapshot: (s: Snapshot) => void, onError: (e: Error) => void): () => void;
  /** Applies all ops (atomically per 400-op chunk on Firestore). */
  commit(ops: Op[]): Promise<void>;
}

export const CHUNK = 400;

/** Remove undefined values (Firestore rejects them) while keeping the data JSON-safe. */
export function clean<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
