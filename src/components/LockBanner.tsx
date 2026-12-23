import { useState } from 'react';
import { isAdminActor, readCachedIdentity } from '../lib/identity';
import { unlockAudit } from '../storage/indexedDbRepository';
import type { AuditMeta } from '../types';
import { isAuditLocked } from '../types';

export function LockBanner({
  audit,
  onUnlocked,
}: {
  audit: AuditMeta;
  onUnlocked: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  if (!isAuditLocked(audit)) return null;

  const signedIn = Boolean(readCachedIdentity());
  const admin = isAdminActor();
  const canUnlock = !signedIn || admin;

  return (
    <section className="mb-4 rounded-2xl bg-navy px-4 py-3 text-white">
      <p className="font-semibold">This audit is locked</p>
      <p className="mt-1 text-sm text-white/80">
        Scores, photos and checklist answers are read-only because the audit is completed or finalised.
      </p>
      {canUnlock ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="mt-3 min-h-11 rounded-lg bg-white px-3 text-sm font-semibold text-navy"
        >
          {admin ? 'Admin: reopen audit' : 'Reopen audit'}
        </button>
      ) : (
        <p className="mt-2 text-sm">Only a TWE admin can reopen a locked audit.</p>
      )}
      {open ? (
        <div className="mt-3 grid gap-2">
          <label className="grid gap-1 text-sm">
            Written reason for reopening
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              className="rounded-xl px-3 py-2 text-ink"
            />
          </label>
          {error ? <p className="text-sm text-risk-m">{error}</p> : null}
          <button
            type="button"
            className="min-h-11 rounded-lg bg-teal px-3 text-sm font-semibold"
            onClick={() => {
              void unlockAudit(audit.id, reason)
                .then(() => {
                  setOpen(false);
                  setReason('');
                  onUnlocked();
                })
                .catch((err: unknown) => {
                  setError(err instanceof Error ? err.message : 'Could not reopen the audit.');
                });
            }}
          >
            Confirm reopen
          </button>
        </div>
      ) : null}
    </section>
  );
}
