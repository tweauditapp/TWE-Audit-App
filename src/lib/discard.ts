import { auditDatabase, auditRepository, isKnownSampleAuditId } from '../storage/indexedDbRepository';
import type { AuditMeta } from '../types';
import { isAuditDeletable } from '../types';

const DISCARDED_KEY = 'twe-discarded-audit-ids';
const PENDING_CLOUD_DELETE_KEY = 'twe-discarded-pending-cloud-delete';

function readIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  } catch {
    // ignore
  }
}

/** Only unlocked Draft / In Progress audits that are not samples may be discarded. */
export function canDiscardAudit(audit: AuditMeta | null | undefined): boolean {
  if (!audit) return false;
  if (audit.isSample || isKnownSampleAuditId(audit.id)) return false;
  return isAuditDeletable(audit);
}

export function readDiscardedAuditIds(): Set<string> {
  return new Set(readIds(DISCARDED_KEY));
}

export function readPendingCloudDeletes(): string[] {
  return readIds(PENDING_CLOUD_DELETE_KEY);
}

export function markCloudDeleteDone(auditId: string): void {
  writeIds(PENDING_CLOUD_DELETE_KEY, readPendingCloudDeletes().filter((id) => id !== auditId));
}

/**
 * Permanently removes an in-progress audit and all its answers, photos, documents and queue entries
 * from this device, and records a tombstone so a cloud pull can never bring it back.
 */
export async function discardAudit(auditId: string): Promise<void> {
  const audit = await auditRepository.getAudit(auditId);
  if (!audit) return;
  if (!canDiscardAudit(audit)) {
    throw new Error('Only in-progress audits can be discarded. Completed audits stay locked for history.');
  }
  const db = auditDatabase;
  await db.transaction(
    'rw',
    [db.audits, db.responses, db.photos, db.documentationItems, db.docAttachments, db.qrReviews, db.followUps, db.auditLogs, db.syncQueue],
    async () => {
      const childIds = new Set<string>([auditId]);
      for (const table of [db.responses, db.photos, db.documentationItems, db.docAttachments, db.followUps, db.auditLogs]) {
        const keys = await table.where('auditId').equals(auditId).primaryKeys();
        keys.forEach((key) => childIds.add(String(key)));
      }
      await db.audits.delete(auditId);
      await db.responses.where('auditId').equals(auditId).delete();
      await db.photos.where('auditId').equals(auditId).delete();
      await db.documentationItems.where('auditId').equals(auditId).delete();
      await db.docAttachments.where('auditId').equals(auditId).delete();
      await db.qrReviews.delete(auditId);
      await db.followUps.where('auditId').equals(auditId).delete();
      await db.auditLogs.where('auditId').equals(auditId).delete();
      const queue = (await db.syncQueue.toArray()) as Array<{ id: string; entityId: string; auditId?: string }>;
      const remove = queue
        .filter(
          (item) =>
            item.auditId === auditId ||
            childIds.has(item.entityId) ||
            item.entityId === auditId ||
            item.entityId.startsWith(auditId + ':'),
        )
        .map((item) => item.id);
      if (remove.length) await db.syncQueue.bulkDelete(remove);
    },
  );
  writeIds(DISCARDED_KEY, [...readIds(DISCARDED_KEY), auditId]);
  writeIds(PENDING_CLOUD_DELETE_KEY, [...readPendingCloudDeletes(), auditId]);
  try {
    window.dispatchEvent(new Event('twe-sync-queue-changed'));
  } catch {
    // ignore
  }
}
