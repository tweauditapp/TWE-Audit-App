import { useCallback, useEffect, useState } from 'react';
import { useOnline } from './useOnline';
import { getPendingSyncInfo, SYNC_QUEUE_EVENT, AUDITS_CHANGED_EVENT } from '../storage/indexedDbRepository';

export interface BackupStatus {
  online: boolean;
  pendingCount: number;
  pendingAuditIds: string[];
  hasUnattributed: boolean;
  syncing: boolean;
  configured: boolean;
  signedIn: boolean;
  lastSyncedAt: string | null;
  lastError: string;
  refresh: () => Promise<void>;
}

/** Live view of what is saved on this device only versus backed up to the cloud. */
export function useBackupStatus(): BackupStatus {
  const online = useOnline();
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingAuditIds, setPendingAuditIds] = useState<string[]>([]);
  const [hasUnattributed, setHasUnattributed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const info = await getPendingSyncInfo();
      setPendingCount(info.count);
      setPendingAuditIds(info.auditIds);
      setHasUnattributed(info.hasUnattributed);
    } catch {
      // Keep the last known state.
    }
  }, []);

  useEffect(() => {
    void refresh();
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    void import('../lib/supabaseSync')
      .then((m) => {
        if (cancelled) return;
        unsubscribe = m.subscribeSync((snapshot) => {
          setSyncing(snapshot.status === 'Syncing...');
          setConfigured(snapshot.configured);
          setSignedIn(snapshot.signedIn);
          setLastSyncedAt(snapshot.lastSyncedAt);
          setLastError(snapshot.lastError);
          void refresh();
        });
      })
      .catch(() => undefined);
    const onChange = () => void refresh();
    window.addEventListener(SYNC_QUEUE_EVENT, onChange);
    window.addEventListener(AUDITS_CHANGED_EVENT, onChange);
    window.addEventListener('online', onChange);
    window.addEventListener('offline', onChange);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      unsubscribe?.();
      window.removeEventListener(SYNC_QUEUE_EVENT, onChange);
      window.removeEventListener(AUDITS_CHANGED_EVENT, onChange);
      window.removeEventListener('online', onChange);
      window.removeEventListener('offline', onChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  return {
    online,
    pendingCount,
    pendingAuditIds,
    hasUnattributed,
    syncing,
    configured,
    signedIn,
    lastSyncedAt,
    lastError,
    refresh,
  };
}

export function formatClock(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false });
}
