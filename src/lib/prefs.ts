'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** Small per-device preferences (not synced): stored in localStorage, shared across components. */
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ }
  listeners.forEach((l) => l());
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = () => cb();
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage); };
}

export function usePref(key: string, fallback: string): [string, (v: string) => void] {
  const value = useSyncExternalStore(subscribe, () => read(key) ?? fallback, () => fallback);
  const set = useCallback((v: string) => write(key, v), [key]);
  return [value, set];
}

export const getPref = read;
export const setPref = write;

export const LAST_ACCOUNT_KEY = 'pw-last-account';
export const HIDE_BALANCE_KEY = 'pw-hide-balance';
