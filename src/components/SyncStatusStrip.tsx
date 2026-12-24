import { useEffect, useRef, useState } from 'react';
import { formatClock, useBackupStatus } from '../hooks/useBackupStatus';
import { hapticLight } from '../utils/haptics';

type Tone = 'green' | 'amber' | 'blue' | 'grey';

const DOT: Record<Tone, string> = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  blue: 'bg-sky-500',
  grey: 'bg-slate-400',
};

/** Slim always-visible sync status and tap-to-sync strip, shown directly under the audit progress bar. */
export function SyncStatusStrip({ auditId, isSample }: { auditId: string; isSample?: boolean }) {
  const status = useBackupStatus();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; tone: Tone } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function flash(text: string, tone: Tone, ms = 6000) {
    setFeedback({ text, tone });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(null), ms);
  }

  const unsynced =
    !isSample && (status.pendingAuditIds.includes(auditId) || (status.hasUnattributed && status.pendingCount > 0));
  const unsyncedCount = Math.max(1, status.pendingCount);

  async function onTap() {
    if (busy) return;
    hapticLight();
    setBusy(true);
    try {
      const sync = await import('../lib/supabaseSync');
      const result = await sync.testCloudConnection();
      if (!result.ok) {
        flash('No signal, saved on device', 'amber');
        return;
      }
      if (isSample) {
        flash('Connected. Sample audit stays on this device', 'grey');
        return;
      }
      if (!result.configured) {
        flash('Connected. Cloud backup not set up', 'grey');
        return;
      }
      if (!status.signedIn) {
        flash('Connected. Sign in to back up', 'amber');
        return;
      }
      const snapshot = await sync.syncNow();
      await status.refresh();
      if (snapshot.lastError) {
        flash('Connected, backup did not finish. Try again', 'amber');
        return;
      }
      flash('Synced at ' + formatClock(snapshot.lastSyncedAt ?? new Date().toISOString()), 'green', 8000);
    } catch {
      flash('No signal, saved on device', 'amber');
    } finally {
      setBusy(false);
    }
  }

  let tone: Tone = 'grey';
  let text = '';
  let action = 'Tap to sync';
  const syncing = busy || status.syncing;

  if (syncing) {
    tone = 'blue';
    text = 'Syncing to cloud...';
    action = '';
  } else if (feedback) {
    tone = feedback.tone;
    text = feedback.text;
    action = status.online ? 'Tap to sync' : 'Test connection';
  } else if (!status.online) {
    tone = 'amber';
    text = 'Offline, saved on device';
    action = 'Test connection';
  } else if (isSample) {
    tone = 'grey';
    text = 'Sample audit, saved on device';
  } else if (!status.configured) {
    tone = 'grey';
    text = 'Saved on this device';
    action = 'Test connection';
  } else if (!status.signedIn) {
    tone = 'amber';
    text = 'On this device only';
    action = 'Test connection';
  } else if (unsynced) {
    tone = 'amber';
    text = unsyncedCount + ' unsynced change' + (unsyncedCount === 1 ? '' : 's');
  } else if (status.lastSyncedAt) {
    tone = 'green';
    text = 'Backed up to cloud';
  } else {
    tone = 'amber';
    text = 'On this device only';
  }

  const bold = !syncing && !feedback && status.online && unsynced;

  return (
    <button
      type="button"
      onClick={() => void onTap()}
      disabled={busy}
      data-testid="sync-status-strip"
      aria-live="polite"
      className="mt-2 flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg bg-slate-bg px-2.5 text-left ring-1 ring-inset ring-line active:bg-slate-200/70"
    >
      <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-navy">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]} ${syncing ? 'animate-pulse' : ''}`}
          aria-hidden="true"
        />
        <span className="truncate">{text}</span>
      </span>
      {action ? (
        <span
          className={`shrink-0 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] text-teal-dark ring-1 ring-teal/30 ${bold ? 'font-bold' : 'font-semibold'}`}
        >
          {action}
        </span>
      ) : null}
    </button>
  );
}
