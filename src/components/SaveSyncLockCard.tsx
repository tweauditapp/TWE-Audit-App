import { useState, type ReactNode } from 'react';
import { formatClock, useBackupStatus } from '../hooks/useBackupStatus';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditMeta } from '../types';
import { isAuditLocked } from '../types';
import { hapticSuccess } from '../utils/haptics';

type Tone = 'green' | 'amber' | 'neutral' | 'blue';

const DOT: Record<Tone, string> = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  neutral: 'bg-slate-400',
  blue: 'bg-sky-500',
};
const TEXT: Record<Tone, string> = {
  green: 'text-emerald-800',
  amber: 'text-amber-950',
  neutral: 'text-navy',
  blue: 'text-navy',
};

function Row({
  step,
  label,
  tone,
  value,
  action,
}: {
  step: number;
  label: string;
  tone: Tone;
  value: string;
  action?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line py-2.5 first:border-t-0">
      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
        {step}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-semibold text-navy">{label}</p>
        <p className={`flex items-center gap-1.5 text-sm ${TEXT[tone]}`}>
          <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden="true" />
          <span className="min-w-0 break-words">{value}</span>
        </p>
      </div>
      {action ? <div className="ml-9 shrink-0 sm:ml-0">{action}</div> : null}
    </li>
  );
}

const smallButton =
  'min-h-10 whitespace-nowrap rounded-lg border border-navy/30 bg-white px-3 text-sm font-semibold text-navy disabled:opacity-60';

/** Step 5 end-of-audit SOP: Save, check connection, sync, then lock. */
export function SaveSyncLockCard({ audit }: { audit: AuditMeta }) {
  const status = useBackupStatus();
  const [savedAt, setSavedAt] = useState('');
  const [saveError, setSaveError] = useState('');
  const [connection, setConnection] = useState<'unknown' | 'testing' | 'connected' | 'offline'>('unknown');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);

  const unsynced =
    !audit.isSample &&
    (status.pendingAuditIds.includes(audit.id) || (status.hasUnattributed && status.pendingCount > 0));
  const locked = isAuditLocked(audit);

  async function saveNow() {
    setSaveError('');
    try {
      const stored = await auditRepository.getAudit(audit.id);
      if (!stored) throw new Error('missing');
      hapticSuccess();
      setSavedAt(formatClock(new Date().toISOString()));
    } catch {
      setSaveError('Could not confirm the save. Keep this screen open and try again.');
    }
  }

  async function testConnection() {
    setConnection('testing');
    try {
      const sync = await import('../lib/supabaseSync');
      const result = await sync.testCloudConnection();
      setConnection(result.ok ? 'connected' : 'offline');
    } catch {
      setConnection('offline');
    }
  }

  async function syncNow() {
    setSyncBusy(true);
    setSyncMessage('');
    try {
      const sync = await import('../lib/supabaseSync');
      const check = await sync.testCloudConnection();
      setConnection(check.ok ? 'connected' : 'offline');
      if (!check.ok) {
        setSyncMessage('No internet connection detected. Your audit is safely saved on this device.');
        return;
      }
      const snapshot = await sync.syncNow();
      await status.refresh();
      if (snapshot.lastError) setSyncMessage('Backup did not finish: ' + snapshot.lastError);
    } catch {
      setSyncMessage('Backup did not finish. Your audit is safely saved on this device.');
    } finally {
      setSyncBusy(false);
    }
  }

  // 1. Saved on device
  const savedValue = saveError
    ? saveError
    : savedAt
      ? `Saved at ${savedAt}`
      : `Saved on this device (last change ${formatClock(audit.updatedAt)})`;

  // 2. Connection
  const connectionTone: Tone =
    connection === 'connected' ? 'green' : connection === 'offline' ? 'amber' : status.online ? 'neutral' : 'amber';
  const connectionValue =
    connection === 'testing'
      ? 'Testing connection...'
      : connection === 'connected'
        ? 'Connected'
        : connection === 'offline'
          ? 'Offline / No signal'
          : status.online
            ? 'Not tested yet'
            : 'Offline';

  // 3. Cloud backup
  let backupTone: Tone = 'neutral';
  let backupValue = 'Not backed up yet';
  if (audit.isSample) {
    backupValue = 'Sample audit, stays on this device';
  } else if (!status.configured) {
    backupValue = 'Cloud backup not set up on this build';
  } else if (!status.signedIn) {
    backupTone = 'amber';
    backupValue = 'Sign in to back up to the cloud';
  } else if (unsynced && status.syncing) {
    backupTone = 'blue';
    backupValue = 'Connected & Syncing...';
  } else if (unsynced) {
    backupTone = 'amber';
    backupValue = status.online ? 'Waiting to back up' : 'Waiting for Wi-Fi / signal';
  } else if (status.lastSyncedAt) {
    backupTone = 'green';
    backupValue = `Data successfully synced (${formatClock(status.lastSyncedAt)})`;
  }

  // 4. Lock
  const lockTone: Tone = locked ? (unsynced ? 'amber' : 'green') : 'neutral';
  const lockValue = locked ? 'Audit locked & completed' : 'Unlocked (In Progress)';

  const canSync = status.online && status.configured && status.signedIn && !audit.isSample;

  return (
    <section
      className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line"
      aria-labelledby="save-sync-lock-heading"
      data-testid="save-sync-lock-card"
    >
      <h2 id="save-sync-lock-heading" className="font-semibold text-navy">
        Save, Sync &amp; Lock Checklist
      </h2>
      <p className="mt-1 text-sm text-muted">Work through these 4 steps before you leave the site.</p>
      <ol className="mt-2">
        <Row
          step={1}
          label="Saved on device"
          tone={saveError ? 'amber' : 'green'}
          value={savedValue}
          action={
            <button type="button" className={smallButton} onClick={() => void saveNow()}>
              Save Now
            </button>
          }
        />
        <Row
          step={2}
          label="Internet / Wi-Fi connection"
          tone={connectionTone}
          value={connectionValue}
          action={
            <button
              type="button"
              className={smallButton}
              disabled={connection === 'testing'}
              onClick={() => void testConnection()}
            >
              Test Connection
            </button>
          }
        />
        <Row
          step={3}
          label="Cloud backup"
          tone={backupTone}
          value={backupValue}
          action={
            canSync ? (
              <button type="button" className={smallButton} disabled={syncBusy || status.syncing} onClick={() => void syncNow()}>
                {syncBusy ? 'Syncing...' : 'Sync Now'}
              </button>
            ) : null
          }
        />
        <Row step={4} label="Audit lock" tone={lockTone} value={lockValue} />
      </ol>
      {syncMessage ? <p className="mt-1 text-sm text-amber-950">{syncMessage}</p> : null}

      {locked && unsynced ? (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950" role="status">
          Audit locked on this device. Do not close this app until you connect to Wi-Fi so your data syncs to the cloud.
        </p>
      ) : null}
      {locked && !unsynced && status.configured && status.signedIn && !audit.isSample ? (
        <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800" role="status">
          Data successfully synced and locked.
        </p>
      ) : null}
      {!locked && unsynced ? (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          Saved on this device only. Do not close or clear this app until you connect to Wi-Fi or mobile data and see
          'Data successfully synced'.
        </p>
      ) : null}
    </section>
  );
}
