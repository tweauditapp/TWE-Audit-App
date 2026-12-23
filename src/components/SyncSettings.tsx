import { useEffect, useState } from 'react';
import { isPhotoTimestampEnabled, setPhotoTimestampEnabled } from '../lib/images';
import { subscribeSync, syncNow, type SyncSnapshot } from '../lib/supabaseSync';
import { AuthModal } from './AuthModal';

export function SyncSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<SyncSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [timestampOn, setTimestampOn] = useState(() => isPhotoTimestampEnabled());

  useEffect(() => {
    if (!open) return;
    setTimestampOn(isPhotoTimestampEnabled());
    return subscribeSync(setSnapshot);
  }, [open]);

  if (!open) return null;

  function toggleTimestamp() {
    const next = !timestampOn;
    setTimestampOn(next);
    setPhotoTimestampEnabled(next);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-navy">Settings and sync</h2>
            <p className="mt-1 text-sm text-muted">
              Audits stay on this device first. Cloud sync runs only after an invited auditor signs in.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 shrink-0 whitespace-nowrap rounded-lg border border-line px-3.5 text-sm font-semibold"
          >
            Close
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-slate-bg p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Sync status</p>
          <p className="mt-1 break-words text-base font-semibold text-navy sm:text-lg">
            {snapshot?.statusText ?? 'Local Only (No Cloud Keys)'}
          </p>
          <p className="mt-1 text-sm text-muted">
            {snapshot?.queued ?? 0} change{(snapshot?.queued ?? 0) === 1 ? '' : 's'} waiting in the offline queue.
          </p>
          {snapshot?.identity ? (
            <p className="mt-1 break-words text-sm">
              Signed in as {snapshot.identity.name}
              {snapshot.identity.role === 'admin' ? ' · Admin mode' : ''}
            </p>
          ) : null}
        </div>

        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line p-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-navy">Burn date/time stamp onto photos</p>
            <p className="mt-0.5 text-xs text-muted">
              Adds DD/MM/YYYY HH:mm in the bottom-right corner of each new photo for audit proof.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={timestampOn}
            onClick={toggleTimestamp}
            className={`min-h-10 shrink-0 rounded-full px-3 text-xs font-bold ${
              timestampOn ? 'bg-teal text-white' : 'border border-line bg-slate-bg text-muted'
            }`}
          >
            {timestampOn ? 'ON' : 'OFF'}
          </button>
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
