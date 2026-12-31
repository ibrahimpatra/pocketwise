'use client';

import { FormEvent, useState } from 'react';
import { Wallet } from 'lucide-react';
import { friendlyAuthError, useAuth } from '@/data/auth';
import { Button, Field, Input } from './ui';

export function AuthScreen() {
  const auth = useAuth();
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setInfo('');
    if (!email.trim()) return setError('Please enter your email.');
    if (mode !== 'reset' && password.length < 6) return setError('Password must be at least 6 characters.');
    setBusy(true);
    try {
      if (mode === 'in') await auth.signIn(email, password);
      else if (mode === 'up') await auth.signUp(email, password);
      else { await auth.resetPassword(email); setInfo('Password reset email sent. Check your inbox.'); }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(''); setBusy(true);
    try { await auth.signInWithGoogle(); } catch (err) { setError(friendlyAuthError(err)); } finally { setBusy(false); }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8">
      <div className="mb-8 text-center">
        <span className="glow mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-primary text-primary-fg"><Wallet size={32} /></span>
        <h1 className="text-display font-bold">Pocketwise</h1>
        <p className="text-body text-muted">Know where your money goes.</p>
      </div>
      <div>
        <form onSubmit={submit} noValidate className="glass-strong rounded-3xl p-6">
          <h2 className="mb-4 text-title font-bold">{mode === 'in' ? 'Welcome back' : mode === 'up' ? 'Create your account' : 'Reset password'}</h2>
          <Field label="Email"><Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
          {mode !== 'reset' && (
            <Field label="Password">
              <Input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {error && <p role="alert" className="mb-4 rounded-2xl bg-expense/10 px-4 py-2 text-body font-medium text-expense">{error}</p>}
          {info && <p role="status" className="mb-4 rounded-2xl bg-income/10 px-4 py-2 text-body font-medium text-income">{info}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset email'}
          </Button>
          {mode !== 'reset' && (
            <Button variant="outline" size="lg" className="mt-4 w-full" onClick={google} disabled={busy}>Continue with Google</Button>
          )}
        </form>
        <div className="mt-6 flex flex-col items-center gap-2 text-body">
          {mode === 'in' && <>
            <button className="font-semibold text-primary" onClick={() => { setMode('up'); setError(''); }}>New here? Create an account</button>
            <button className="text-muted" onClick={() => { setMode('reset'); setError(''); }}>Forgot password?</button>
          </>}
          {mode !== 'in' && <button className="font-semibold text-primary" onClick={() => { setMode('in'); setError(''); setInfo(''); }}>Back to sign in</button>}
        </div>
      </div>
    </main>
  );
}
