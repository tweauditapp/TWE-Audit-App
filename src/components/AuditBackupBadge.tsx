import { useBackupStatus } from '../hooks/useBackupStatus';

/** Small, calm backup badge for one open audit. */
export function AuditBackupBadge({ auditId, isSample }: { auditId: string; isSample?: boolean }) {
  const status = useBackupStatus();
  if (isSample) return null;

  const unsynced =
    status.pendingAuditIds.includes(auditId) || (status.hasUnattributed && status.pendingCount > 0);

  if (!unsynced) {
    if (!status.configured || !status.signedIn) {
      return (
        <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-slate-bg px-3 py-1 text-xs font-semibold text-navy">
          <span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />
          Saved on this device
        </p>
      );
    }
    return (
      <p
        className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200"
        data-testid="audit-backup-badge"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
        Backed up to cloud
      </p>
    );
  }

  const canSync = status.online && status.configured && status.signedIn;
  return (
    <button
      type="button"
      disabled={!canSync || status.syncing}
      data-testid="audit-backup-badge"
      onClick={() => {
        if (!canSync) return;
        void import('../lib/supabaseSync').then((m) => m.syncNow()).then(() => status.refresh());
      }}
      className="mb-3 inline-flex min-h-8 items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-950 ring-1 ring-amber-300 disabled:opacity-100"
    >
      <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
      {status.syncing ? 'Backing up...' : canSync ? 'On this device only · Tap to sync' : 'On this device only'}
    </button>
  );
}
