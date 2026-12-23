import { useState, type FormEvent } from 'react';
import { isSupabaseConfigured, signInWithPassword, signOut } from '../lib/supabaseSync';
import { readCachedIdentity } from '../lib/identity';

export function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const identity = readCachedIdentity();

  if (!open) return null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signInWithPassword(email, password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-navy">Auditor sign in</h2>
            <p className="mt-1 text-sm text-muted">
              Accounts are invite-only. A TWE admin creates each auditor in Supabase. There is no public sign-up.
            </p>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 shrink-0 whitespace-nowrap rounded-lg border border-line px-3.5 text-sm font-semibold">
            Close
          </button>
        </div>

        {!isSupabaseConfigured() ? (
          <p className="mt-4 rounded-xl bg-slate-bg p-3 text-sm">
            Cloud keys are not configured. The app stays in Local Only mode and audits remain on this device.
          </p>
        ) : identity ? (
          <div className="mt-4 grid gap-3">
            <p className="text-sm">
              Signed in as <strong>{identity.name}</strong> ({identity.email})
              {identity.role === 'admin' ? ' · Admin' : ''}
            </p>
            <button
              type="button"
              className="min-h-12 rounded-xl border border-line text-sm font-semibold"
              onClick={() => {
                void signOut().then(onClose);
              }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)} className="mt-4 grid gap-3">
            <label className="grid gap-1 text-sm font-medium">
              Work email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-12 rounded-xl border border-line px-3 font-normal"
                autoComplete="username"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="min-h-12 rounded-xl border border-line px-3 font-normal"
                autoComplete="current-password"
              />
            </label>
            {error ? <p className="text-sm font-medium text-maroon">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="min-h-12 rounded-xl bg-teal text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
