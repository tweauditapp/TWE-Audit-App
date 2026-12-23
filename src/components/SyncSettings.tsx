import { useEffect, useState } from 'react';
import { subscribeSync, syncNow, type SyncSnapshot } from '../lib/supabaseSync';
import { AuthModal } from './AuthModal';

export function SyncSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<SyncSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => subscribeSync(setSnapshot), []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy/40 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-navy">Settings and sync</h2>
            <p className="mt-1 text-sm text-muted">
              Audits stay on this device first. Cloud sync runs only after an invited auditor signs in.
            </p>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">
            Close
          </button>
        </div>
        <div className="mt-4 rounded-xl bg-slate-bg p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Sync status</p>
          <p className="mt-1 text-lg font-semibold text-navy">{snapshot?.statusText ?? 'Local Only (No Cloud Keys)'}</p>
          <p className="mt-1 text-sm text-muted">
            {snapshot?.queued ?? 0} change{(snapshot?.queued ?? 0) === 1 ? '' : 's'} waiting in the offline queue.
          </p>
          {snapshot?.identity ? (
            <p className="mt-1 text-sm">
              Signed in as {snapshot.identity.name}
              {snapshot.identity.role === 'admin' ? ' · Admin mode' : ''}
            </p>
          ) : null}
        </div>
        <div className="mt-4 grid gap-2">
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="min-h-12 rounded-xl border border-line text-sm font-semibold"
          >
            {snapshot?.signedIn ? 'Account' : 'Sign in'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void syncNow().finally(() => setBusy(false));
            }}
            className="min-h-12 rounded-xl bg-teal text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
