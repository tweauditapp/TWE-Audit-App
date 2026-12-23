import { useEffect, useState } from 'react';
import { subscribeSync, syncNow, type SyncSnapshot } from '../lib/supabaseSync';

export function SyncSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<SyncSnapshot | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeSync(setSnapshot), []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy/40 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-2xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-navy">Settings and sync</h2>
            <p className="mt-1 text-sm text-muted">
              Audits stay on this device in IndexedDB. Cloud sync runs only after Supabase is configured.
            </p>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold">
            Close
          </button>
        </div>
        <div className="mt-4 rounded-xl bg-slate-bg p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Sync status</p>
          <p className="mt-1 text-lg font-semibold text-navy">{snapshot?.status ?? 'Local Only'}</p>
          <p className="mt-1 text-sm text-muted">
            {snapshot?.configured
              ? `${snapshot.queued} change${snapshot.queued === 1 ? '' : 's'} waiting in the offline queue.`
              : 'Local Only. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY when the cloud project is ready.'}
          </p>
          {snapshot?.lastSyncedAt ? (
            <p className="mt-1 text-xs text-muted">Last sync: {new Date(snapshot.lastSyncedAt).toLocaleString('en-ZA')}</p>
          ) : null}
          {snapshot?.lastError ? <p className="mt-2 text-sm font-medium text-maroon">{snapshot.lastError}</p> : null}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void syncNow().finally(() => setBusy(false));
          }}
          className="mt-4 min-h-12 w-full rounded-xl bg-teal text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>
    </div>
  );
}
