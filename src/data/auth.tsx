'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isFirebaseConfigured } from './config';

export interface AuthUser {
  uid: string;
  email: string | null;
  name: string | null;
}

interface AuthApi {
  status: 'loading' | 'signed-out' | 'signed-in';
  mode: 'firebase' | 'local';
  user: AuthUser | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthApi | null>(null);

const LOCAL_USER: AuthUser = { uid: 'local', email: null, name: null };

export function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email': return 'That email address looks invalid.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential': return 'Wrong email or password.';
    case 'auth/email-already-in-use': return 'An account with this email already exists. Try signing in.';
    case 'auth/weak-password': return 'Password is too weak (use at least 6 characters).';
    case 'auth/too-many-requests': return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed': return 'Network problem. Check your connection.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request': return 'Sign-in was cancelled.';
    case 'auth/operation-not-allowed': return 'This sign-in method is not enabled in your Firebase console.';
    case 'auth/unauthorized-domain': return 'This domain is not authorised in Firebase Auth settings.';
    default: return (e as Error)?.message || 'Something went wrong.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthApi['status']>(isFirebaseConfigured ? 'loading' : 'signed-in');
  const [user, setUser] = useState<AuthUser | null>(isFirebaseConfigured ? null : LOCAL_USER);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const [{ getFirebaseAuth }, { onAuthStateChanged }] = await Promise.all([import('./firebase'), import('firebase/auth')]);
      if (cancelled) return;
      unsub = onAuthStateChanged(getFirebaseAuth(), (u) => {
        if (u) {
          setUser({ uid: u.uid, email: u.email, name: u.displayName });
          setStatus('signed-in');
        } else {
          setUser(null);
          setStatus('signed-out');
        }
      });
    })().catch(() => setStatus('signed-out'));
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  const withAuth = useCallback(async <T,>(fn: (a: import('firebase/auth').Auth, m: typeof import('firebase/auth')) => Promise<T>) => {
    const [{ getFirebaseAuth }, m] = await Promise.all([import('./firebase'), import('firebase/auth')]);
    return fn(getFirebaseAuth(), m);
  }, []);

  const api = useMemo<AuthApi>(() => ({
    status,
    mode: isFirebaseConfigured ? 'firebase' : 'local',
    user,
    signIn: (email, password) => withAuth(async (a, m) => { await m.signInWithEmailAndPassword(a, email.trim(), password); }),
    signUp: (email, password) => withAuth(async (a, m) => { await m.createUserWithEmailAndPassword(a, email.trim(), password); }),
    signInWithGoogle: () => withAuth(async (a, m) => { await m.signInWithPopup(a, new m.GoogleAuthProvider()); }),
    resetPassword: (email) => withAuth(async (a, m) => { await m.sendPasswordResetEmail(a, email.trim()); }),
    signOut: async () => {
      if (!isFirebaseConfigured) return;
      await withAuth(async (a, m) => { await m.signOut(a); });
    },
  }), [status, user, withAuth]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
