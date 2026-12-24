import { useState, type FormEvent } from 'react';
import { signInWithPassword, signUpWithPassword } from '../lib/supabaseSync';
import { hapticSuccess } from '../utils/haptics';

export function SignInScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim() || !password) {
      setError('Enter your work email and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Choose a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithPassword(email, password);
        hapticSuccess();
        onSignedIn();
      } else {
        const result = await signUpWithPassword(email, password, fullName);
        if (result.identity) {
          hapticSuccess();
          onSignedIn();
        } else {
          setInfo('Account created. Check your email to confirm it, then sign in.');
          setMode('signin');
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign in failed.';
      if (mode === 'signup' && /signup.*disabled|signups not allowed|not allowed/i.test(message)) {
        setError('New accounts are invite-only. Ask your TWE admin to create your account.');
      } else if (/invalid login credentials/i.test(message)) {
        setError('Email or password is incorrect.');
      } else if (/failed to fetch|network/i.test(message)) {
        setError('No connection. Connect to the internet to sign in the first time.');
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-bg px-4 py-8 text-ink">
      <main className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="inline-flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl bg-[#620f19] shadow-md ring-1 ring-black/5">
            <img src="/icon-192.png" alt="TWE Audit" className="h-full w-full object-contain" />
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-navy">TWE Audit</h1>
          <p className="mt-1 text-sm text-muted">
            {mode === 'signin' ? 'Sign in to continue' : 'Create your auditor account'}
          </p>
        </div>

        <form onSubmit={(event) => void onSubmit(event)} className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
          {mode === 'signup' ? (
            <label className="grid gap-1 text-sm font-medium">
              Full name
              <input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                className="min-h-12 w-full rounded-xl border border-line px-3 font-normal"
              />
            </label>
          ) : null}
          <label className="grid gap-1 text-sm font-medium">
            Work email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              inputMode="email"
              className="min-h-12 w-full rounded-xl border border-line px-3 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              className="min-h-12 w-full rounded-xl border border-line px-3 font-normal"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-lg bg-maroon/10 px-3 py-2 text-sm font-medium text-maroon">
              {error}
            </p>
          ) : null}
          {info ? <p className="rounded-lg bg-teal/10 px-3 py-2 text-sm font-medium text-teal-dark">{info}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="min-h-12 rounded-xl bg-teal text-base font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-muted">
          {mode === 'signin' ? 'Need an account? ' : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setError('');
              setInfo('');
            }}
            className="font-semibold text-teal"
          >
            {mode === 'signin' ? 'Create account' : 'Sign in'}
          </button>
        </p>
        <p className="mt-3 text-center text-xs text-muted">
          After signing in once, you can keep working offline on site.
        </p>
      </main>
    </div>
  );
}
