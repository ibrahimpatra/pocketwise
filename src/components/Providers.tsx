'use client';

import { ReactNode, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/data/auth';
import { StoreProvider, useStore } from '@/data/store';
import { ToastProvider } from './toast';
import { ConfirmProvider } from './ui';
import { PeriodProvider } from './Period';
import { AuthScreen } from './AuthScreen';
import { Onboarding } from './Onboarding';
import { App } from './App';

function applyTheme(theme: 'system' | 'light' | 'dark') {
  try { localStorage.setItem('pw-theme', theme); } catch { /* storage may be blocked */ }
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
}

function Splash({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-soft border-t-primary" aria-hidden />
      <p className="text-sm text-muted" role="status">{message}</p>
      {children}
    </div>
  );
}

function Gate() {
  const { db, ready, stalled, error } = useStore();
  const { signOut, mode } = useAuth();

  useEffect(() => {
    applyTheme(db.settings.theme);
    if (db.settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [db.settings.theme]);

  if (error && !ready) {
    return (
      <Splash message={error}>
        {mode === 'firebase' && <button className="rounded-xl bg-soft px-4 py-2 text-sm font-semibold" onClick={() => signOut()}>Sign out</button>}
      </Splash>
    );
  }
  if (!ready) {
    return (
      <Splash message={stalled ? 'Still loading… check your connection and Firebase configuration.' : 'Loading your data…'}>
        {stalled && mode === 'firebase' && <button className="rounded-xl bg-soft px-4 py-2 text-sm font-semibold" onClick={() => signOut()}>Sign out</button>}
      </Splash>
    );
  }
  if (!db.settings.onboarded) return <Onboarding />;
  return (
    <PeriodProvider>
      <App />
    </PeriodProvider>
  );
}

function AuthGate() {
  const auth = useAuth();
  if (auth.status === 'loading') return <Splash message="Loading…" />;
  if (auth.status === 'signed-out' || !auth.user) return <AuthScreen />;
  return (
    <StoreProvider uid={auth.user.uid} mode={auth.mode}>
      <Gate />
    </StoreProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <div className="mx-auto min-h-dvh w-full max-w-md bg-bg">
            <AuthGate />
          </div>
        </AuthProvider>
      </ConfirmProvider>
      {children}
    </ToastProvider>
  );
}
