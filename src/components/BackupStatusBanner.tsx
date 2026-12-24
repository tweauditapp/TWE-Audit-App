import { useState } from 'react';
import { formatClock, useBackupStatus } from '../hooks/useBackupStatus';

type TestState =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'offline' }
  | { kind: 'syncing' }
  | { kind: 'synced'; at: string }
  | { kind: 'problem'; message: string };

/**
 * Plain backup status for auditors, plus a real "Test Connection & Sync" check.
 * Shows nothing alarming when everything is backed up.
 */
export function BackupStatusBanner() {
  const status = useBackupStatus();
  const [test, setTest] = useState<TestState>({ kind: 'idle' });

  async function testAndSync() {
    setTest({ kind: 'testing' });
    try {
      const sync = await import('../lib/supabaseSync');
      const result = await sync.testCloudConnection();
      if (!result.ok) {
        setTest({ kind: 'offline' });
        return;
      }
      if (!result.configured) {
        await status.refresh();
        setTest({ kind: 'problem', message: 'Connected. Cloud backup is not set up on this build, so audits stay on this device.' });
        return;
      }
      if (!status.signedIn) {
        setTest({ kind: 'problem', message: 'Connected, but you are not signed in. Sign in under Settings / Sync to back up.' });
        return;
      }
      setTest({ kind: 'syncing' });
      const snapshot = await sync.syncNow();
      await status.refresh();
      if (snapshot.lastError) {
        setTest({ kind: 'problem', message: 'Connected, but the backup did not finish: ' + snapshot.lastError });
        return;
      }
      if (snapshot.queued > 0) {
        setTest({ kind: 'problem', message: 'Connected. Some changes are still waiting to back up. Try again shortly.' });
        return;
      }
      setTest({ kind: 'synced', at: snapshot.lastSyncedAt ?? new Date().toISOString() });
    } catch {
      setTest({ kind: 'offline' });
    }
  }

  const pending = status.pendingCount;
  const busy = test.kind === 'testing' || test.kind === 'syncing';

  let tone = 'border-line bg-white text-ink';
  let text = '';
  if (pending > 0 && !status.online) {
    tone = 'border-amber-300 bg-amber-50 text-amber-950';
    text = `Saved on this device only (${pending} unsynced). Do not close or clear this app until you connect to Wi-Fi or mobile data and see 'Data successfully synced'.`;
  } else if (pending > 0 && status.syncing) {
    tone = 'border-sky-200 bg-sky-50 text-navy';
    text = `Backing up ${pending} change${pending === 1 ? '' : 's'} to the cloud...`;
  } else if (pending > 0) {
    tone = 'border-amber-300 bg-amber-50 text-amber-950';
    text = `Saved on this device only. ${pending} change${pending === 1 ? '' : 's'} waiting to back up. Do not close or clear this app until you see 'Data successfully synced'.`;
  } else if (status.configured && status.signedIn && status.lastSyncedAt) {
    tone = 'border-emerald-200 bg-emerald-50 text-emerald-900';
    text = `All changes backed up to the cloud. Last sync ${formatClock(status.lastSyncedAt)}.`;
  }

  let result: { tone: string; text: string } | null = null;
  if (test.kind === 'testing') result = { tone: 'text-navy', text: 'Testing connection...' };
  else if (test.kind === 'syncing') result = { tone: 'text-navy', text: 'Connected & Syncing...' };
  else if (test.kind === 'offline')
    result = {
      tone: 'text-amber-950',
      text: 'No internet connection detected. Your audit is safely saved on this device. Do not close or clear this app until you connect to Wi-Fi or mobile data.',
    };
  else if (test.kind === 'synced')
    result = { tone: 'font-semibold text-emerald-800', text: `Data successfully synced to cloud. Synced at ${formatClock(test.at)}` };
  else if (test.kind === 'problem') result = { tone: 'text-amber-950', text: test.message };

  if (!text && !result) {
    // Nothing pending and nothing backed up yet: still offer the connection test, quietly.
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2">
        <p className="min-w-0 text-sm text-muted">Check your backup before leaving site.</p>
        <TestButton busy={busy} onClick={() => void testAndSync()} />
      </div>
    );
  }

  return (
    <div className={`mb-4 rounded-xl border px-3 py-2 ${tone}`} role="status" aria-live="polite" data-testid="backup-banner">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {text ? <p className="min-w-0 flex-1 basis-48 text-sm font-medium">{text}</p> : <span className="flex-1" />}
        <TestButton busy={busy} onClick={() => void testAndSync()} />
      </div>
      {result ? <p className={`mt-2 text-sm ${result.tone}`}>{result.text}</p> : null}
    </div>
  );
}

function TestButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="min-h-10 shrink-0 whitespace-nowrap rounded-lg border border-navy/30 bg-white px-3 text-sm font-semibold text-navy disabled:opacity-60"
    >
      {busy ? 'Checking...' : 'Test Connection & Sync'}
    </button>
  );
}
