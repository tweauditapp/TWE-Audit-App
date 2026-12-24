import Dexie, { type Table } from 'dexie';
import { DOCUMENTATION_TEMPLATES } from '../data/documentation';
import { emptyQrReview } from '../data/qr';
import { newId, nowIso } from '../lib/dates';
import { buildFollowUpSchedule, recalculateFollowUpSchedule } from '../lib/followUp';
import { currentActor, currentRole } from '../lib/identity';
import { scoreAudit } from '../lib/scoring';
import type {
  AuditBundle,
  AuditLogEntry,
  AuditMeta,
  DocAttachment,
  DocumentationItem,
  FollowUpRecord,
  IssueReport,
  ItemResponse,
  PhotoRecord,
  QrReview,
  SyncQueueItem,
} from '../types';
import {
  isAuditLocked,
  normalizeAttachment,
  normalizeAudit,
  normalizeFollowUp,
  normalizePhoto,
  normalizeResponse,
} from '../types';
import type { AuditRepository } from './repository';

class TweAuditDatabase extends Dexie {
  audits!: Table<AuditMeta, string>;
  responses!: Table<ItemResponse, string>;
  photos!: Table<PhotoRecord, string>;
  documentationItems!: Table<DocumentationItem, string>;
  docAttachments!: Table<DocAttachment, string>;
  qrReviews!: Table<QrReview, string>;
  followUps!: Table<FollowUpRecord, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  auditLogs!: Table<AuditLogEntry, string>;
  issueReports!: Table<IssueReport, string>;

  constructor() {
    super('twe-audit-app');
    this.version(1).stores({
      audits: 'id, centreName, auditDate, status, updatedAt, isSample',
      responses: 'id, auditId, itemNumber, [auditId+itemNumber]',
      photos: 'id, auditId, itemNumber, [auditId+itemNumber]',
    });
    this.version(2).stores({
      audits: 'id, centreName, auditDate, status, updatedAt, isSample',
      responses: 'id, auditId, itemNumber, [auditId+itemNumber]',
      photos: 'id, auditId, itemNumber, [auditId+itemNumber]',
      documentationItems: 'id, auditId, category',
      docAttachments: 'id, auditId, documentationItemId',
      qrReviews: 'auditId',
      followUps: 'id, auditId, centreName',
      syncQueue: 'id, entity, entityId, updatedAt',
    });
    this.version(3).stores({
      audits: 'id, centreName, auditDate, status, updatedAt, isSample, isArchived',
      responses: 'id, auditId, itemNumber, [auditId+itemNumber]',
      photos: 'id, auditId, itemNumber, [auditId+itemNumber]',
      documentationItems: 'id, auditId, category',
      docAttachments: 'id, auditId, documentationItemId',
      qrReviews: 'auditId',
      followUps: 'id, auditId, centreName',
      syncQueue: 'id, entity, entityId, updatedAt',
      auditLogs: 'id, auditId, createdAt',
      issueReports: 'id, createdAt, auditId',
    });
  }
}

const db = new TweAuditDatabase();

/**
 * iOS Safari (WebKit) can throw "Error preparing Blob/File data to be stored in object store"
 * when a Blob or File is written into IndexedDB. So on disk we keep the bytes as an
 * ArrayBuffer (blobData) plus the MIME type (blobType), and never store the Blob itself.
 * On read we rebuild the Blob, so the rest of the app keeps using record.blob unchanged.
 * Records written earlier by Chrome/desktop that still hold a Blob are read as they are.
 */
interface StoredBytes {
  blobData?: ArrayBuffer | Uint8Array;
  blobType?: string;
}

type StoredPhoto = Omit<PhotoRecord, 'blob'> & StoredBytes & { blob?: Blob };
type StoredAttachment = Omit<DocAttachment, 'blob'> & StoredBytes & { blob?: Blob };
type StoredIssueReport = Omit<IssueReport, 'screenshotBlob'> & {
  screenshotBlob?: Blob | null;
  screenshotBlobData?: ArrayBuffer | Uint8Array;
  screenshotBlobType?: string;
};

function isBlobLike(value: unknown): value is Blob {
  return typeof Blob !== 'undefined' && value instanceof Blob;
}

async function toBytes(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  // Very old Safari fallback.
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file.'));
    reader.readAsArrayBuffer(blob);
  });
}

function rebuildBlob(
  blob: Blob | null | undefined,
  data: ArrayBuffer | Uint8Array | undefined,
  type: string | undefined,
  fallbackType: string | undefined,
): Blob | null {
  if (isBlobLike(blob)) return blob;
  if (data) {
    const part = data instanceof Uint8Array ? (data.slice().buffer as ArrayBuffer) : data;
    return new Blob([part], { type: type || fallbackType || 'application/octet-stream' });
  }
  if (blob) return blob as Blob;
  return null;
}

// All three converters read the file bytes BEFORE any Dexie transaction starts.
async function photoToStored(photo: PhotoRecord): Promise<StoredPhoto> {
  const normalized = normalizePhoto(photo);
  const source = normalized as StoredPhoto;
  const { blob, blobData: existingData, blobType: existingType, ...rest } = source;
  let blobData: ArrayBuffer | Uint8Array;
  let blobType: string;
  if (isBlobLike(blob)) {
    blobData = await toBytes(blob);
    blobType = blob.type || normalized.mimeType || 'image/jpeg';
  } else if (existingData) {
    blobData = existingData;
    blobType = existingType || normalized.mimeType || 'image/jpeg';
  } else {
    blobData = new ArrayBuffer(0);
    blobType = normalized.mimeType || 'image/jpeg';
  }
  return { ...rest, blobData, blobType };
}

function photoFromStored(record: StoredPhoto): PhotoRecord {
  const { blob, blobData, blobType, ...rest } = record;
  const rebuilt = rebuildBlob(blob, blobData, blobType, record.mimeType || 'image/jpeg');
  return normalizePhoto({
    ...(rest as Omit<PhotoRecord, 'blob'>),
    blob: rebuilt ?? new Blob([], { type: record.mimeType || 'image/jpeg' }),
  });
}

async function attachmentToStored(attachment: DocAttachment): Promise<StoredAttachment> {
  const normalized = normalizeAttachment(attachment);
  const source = normalized as StoredAttachment;
  const { blob, blobData: existingData, blobType: existingType, ...rest } = source;
  let blobData: ArrayBuffer | Uint8Array;
  let blobType: string;
  if (isBlobLike(blob)) {
    blobData = await toBytes(blob);
    blobType = blob.type || normalized.mimeType || 'application/octet-stream';
  } else if (existingData) {
    blobData = existingData;
    blobType = existingType || normalized.mimeType || 'application/octet-stream';
  } else {
    blobData = new ArrayBuffer(0);
    blobType = normalized.mimeType || 'application/octet-stream';
  }
  return { ...rest, blobData, blobType };
}

function attachmentFromStored(record: StoredAttachment): DocAttachment {
  const { blob, blobData, blobType, ...rest } = record;
  const rebuilt = rebuildBlob(blob, blobData, blobType, record.mimeType || 'application/octet-stream');
  return normalizeAttachment({
    ...(rest as Omit<DocAttachment, 'blob'>),
    blob: rebuilt ?? new Blob([], { type: record.mimeType || 'application/octet-stream' }),
  });
}

async function issueToStored(report: IssueReport): Promise<StoredIssueReport> {
  const source = report as StoredIssueReport;
  const { screenshotBlob, screenshotBlobData, screenshotBlobType, ...rest } = source;
  if (isBlobLike(screenshotBlob)) {
    return {
      ...rest,
      screenshotBlobData: await toBytes(screenshotBlob),
      screenshotBlobType: screenshotBlob.type || report.screenshotMimeType || 'application/octet-stream',
    };
  }
  if (screenshotBlobData) {
    return {
      ...rest,
      screenshotBlobData,
      screenshotBlobType: screenshotBlobType || report.screenshotMimeType || 'application/octet-stream',
    };
  }
  return { ...rest };
}

function issueFromStored(record: StoredIssueReport): IssueReport {
  const { screenshotBlob, screenshotBlobData, screenshotBlobType, ...rest } = record;
  return {
    ...(rest as Omit<IssueReport, 'screenshotBlob'>),
    screenshotBlob: rebuildBlob(
      screenshotBlob,
      screenshotBlobData,
      screenshotBlobType,
      record.screenshotMimeType || 'application/octet-stream',
    ),
  };
}

const KNOWN_SAMPLE_AUDIT_IDS = new Set(['sample-klerksdorp-2026', 'sample-klerksdorp-2025']);

export function isKnownSampleAuditId(id: string): boolean {
  return KNOWN_SAMPLE_AUDIT_IDS.has(id) || id.startsWith('sample-');
}

async function isSampleAuditRef(auditId?: string): Promise<boolean> {
  if (!auditId) return false;
  if (isKnownSampleAuditId(auditId)) return true;
  const audit = await db.audits.get(auditId);
  return Boolean(audit?.isSample);
}

async function enqueue(entity: string, entityId: string, auditId?: string): Promise<void> {
  try {
    const refId = auditId ?? (entity === 'audits' || entity === 'qr_reviews' ? entityId : undefined);
    if (isKnownSampleAuditId(entityId) || (refId && (await isSampleAuditRef(refId)))) {
      return;
    }
    await db.syncQueue.put({
      id: `${entity}:${entityId}`,
      entity,
      entityId,
      updatedAt: nowIso(),
      auditId: refId ?? '',
    } as SyncQueueItem);
    notifyQueueChanged();
  } catch {
    // Local storage must keep working even if the sync queue cannot be written.
  }
}

export const SYNC_QUEUE_EVENT = 'twe-sync-queue-changed';
export const AUDITS_CHANGED_EVENT = 'twe-audits-changed';

function notifyQueueChanged(): void {
  try {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SYNC_QUEUE_EVENT));
  } catch {
    // ignore
  }
}

function stampAudit(audit: AuditMeta): AuditMeta {
  const actor = currentActor();
  const next = normalizeAudit(audit);
  return {
    ...next,
    createdByUserId: next.createdByUserId || actor.userId,
    createdByEmail: next.createdByEmail || actor.email,
    createdByName: next.createdByName || actor.name,
    updatedByUserId: actor.userId,
    updatedByEmail: actor.email,
    updatedByName: actor.name,
  };
}

async function writeLog(
  auditId: string,
  action: string,
  detail: string,
  reason = '',
): Promise<void> {
  const actor = currentActor();
  const entry: AuditLogEntry = {
    id: newId(),
    auditId,
    action,
    detail,
    reason,
    createdAt: nowIso(),
    userId: actor.userId,
    email: actor.email,
    name: actor.name,
  };
  await db.auditLogs.put(entry);
  await enqueue('audit_logs', entry.id, auditId);
}

async function refreshFollowUp(audit: AuditMeta): Promise<void> {
  const existing = await db.followUps.where('auditId').equals(audit.id).first();
  const responses = await db.responses.where('auditId').equals(audit.id).toArray();
  const photos = await db.photos.where('auditId').equals(audit.id).toArray();
  const score = scoreAudit(audit, responses.map(normalizeResponse), photos.map(normalizePhoto));
  const percent = score.scoreState === 'unscored' ? 79 : score.percent;
  if (!existing) {
    await db.followUps.put(
      buildFollowUpSchedule(audit.id, audit.centreName, audit.auditDate, percent),
    );
    return;
  }
  const shouldRecalc =
    audit.status === 'Completed' ||
    audit.status === 'Exported' ||
    score.scoreState !== 'unscored';
  if (!shouldRecalc) return;
  const next = recalculateFollowUpSchedule(normalizeFollowUp(existing), percent);
  next.centreName = audit.centreName;
  await db.followUps.put(next);
  await enqueue('follow_ups', next.id, audit.id);
}

export async function ensureAuditModules(audit: AuditMeta): Promise<void> {
  const existingDocs = await db.documentationItems.where('auditId').equals(audit.id).count();
  if (existingDocs === 0) {
    const stamp = nowIso();
    await db.documentationItems.bulkPut(
      DOCUMENTATION_TEMPLATES.map((template) => ({
        id: `${audit.id}:${template.key}`,
        auditId: audit.id,
        category: template.category,
        title: template.title,
        relatedItemNumbers: template.relatedItemNumbers,
        lastDate: '',
        nextDueDate: '',
        notes: '',
        updatedAt: stamp,
      })),
    );
  }

  const qr = await db.qrReviews.get(audit.id);
  if (!qr) {
    await db.qrReviews.put(emptyQrReview(audit.id));
  }

  await refreshFollowUp(audit);
}

async function assertWritable(auditId: string): Promise<AuditMeta> {
  const audit = await db.audits.get(auditId);
  if (!audit) throw new Error('This audit could not be found on this device.');
  const normalised = normalizeAudit(audit);
  if (isAuditLocked(normalised)) {
    throw new Error('This audit is locked. An admin must reopen it with a written reason before edits can be saved.');
  }
  return normalised;
}

export class IndexedDbAuditRepository implements AuditRepository {
  async listAudits(): Promise<AuditMeta[]> {
    const rows = await db.audits.toArray();
    return rows.map(normalizeAudit).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getAudit(id: string): Promise<AuditMeta | null> {
    const audit = await db.audits.get(id);
    return audit ? normalizeAudit(audit) : null;
  }

  async saveAudit(audit: AuditMeta): Promise<void> {
    const existing = await db.audits.get(audit.id);
    if (existing && isAuditLocked(normalizeAudit(existing))) {
      const unlocking = Boolean(existing.lockedAt || existing.status === 'Completed' || existing.status === 'Exported')
        && audit.status !== 'Completed'
        && audit.status !== 'Exported'
        && !audit.lockedAt;
      if (!unlocking) {
        throw new Error('This audit is locked. An admin must reopen it with a written reason before edits can be saved.');
      }
    }
    const next = stampAudit(audit);
    if ((next.status === 'Completed' || next.status === 'Exported') && !next.lockedAt) {
      next.lockedAt = nowIso();
      next.lockedBy = currentActor().userId || currentActor().name;
    }
    await db.audits.put(next);
    await ensureAuditModules(next);
    if (!next.isSample) await enqueue('audits', next.id, next.id);
    if (!existing) {
      await writeLog(next.id, 'created', `Audit created for ${next.centreName}.`);
    } else if (existing.status !== next.status) {
      await writeLog(next.id, 'status', `Status changed from ${existing.status} to ${next.status}.`);
    }
    if (
      (next.status === 'Completed' || next.status === 'Exported') &&
      existing &&
      existing.status !== next.status
    ) {
      await writeLog(next.id, 'locked', 'Audit locked after it was marked completed or exported.');
    }
  }

  async deleteAudit(id: string): Promise<void> {
    const audit = await this.getAudit(id);
    if (audit && !((audit.status === 'Draft' || audit.status === 'In Progress') && !isAuditLocked(audit))) {
      throw new Error('Completed audits cannot be deleted. Archive the audit instead.');
    }
    await db.transaction(
      'rw',
      [
        db.audits,
        db.responses,
        db.photos,
        db.documentationItems,
        db.docAttachments,
        db.qrReviews,
        db.followUps,
      ],
      async () => {
        await db.audits.delete(id);
        await db.responses.where('auditId').equals(id).delete();
        await db.photos.where('auditId').equals(id).delete();
        await db.documentationItems.where('auditId').equals(id).delete();
        await db.docAttachments.where('auditId').equals(id).delete();
        await db.qrReviews.delete(id);
        await db.followUps.where('auditId').equals(id).delete();
      },
    );
    if (!audit?.isSample) await enqueue('audits', id, id);
    if (!audit?.isSample) await writeLog(id, 'deleted', 'Draft audit deleted from this device.');
  }

  async archiveAudit(id: string, archived = true): Promise<void> {
    const audit = await this.getAudit(id);
    if (!audit) return;
    const next = stampAudit({
      ...audit,
      isArchived: archived,
      updatedAt: nowIso(),
    });
    await db.audits.put(next);
    if (!audit.isSample) await enqueue('audits', id, id);
    if (!audit.isSample) await writeLog(id, archived ? 'archived' : 'unarchived', archived ? 'Audit archived.' : 'Audit restored from the archive.');
  }

  async getBundle(id: string): Promise<AuditBundle | null> {
    const audit = await this.getAudit(id);
    if (!audit) return null;
    await ensureAuditModules(audit);
    const [responses, photos, documentationItems, docAttachments, qrReview, followUp] =
      await Promise.all([
        this.listResponses(id),
        this.listPhotos(id),
        this.listDocumentationItems(id),
        this.listDocAttachments(id),
        this.getQrReview(id),
        this.getFollowUp(id),
      ]);
    return {
      audit,
      responses,
      photos,
      documentationItems,
      docAttachments,
      qrReview,
      followUp,
    };
  }

  async listResponses(auditId: string): Promise<ItemResponse[]> {
    const rows = await db.responses.where('auditId').equals(auditId).toArray();
    return rows.map(normalizeResponse);
  }

  async saveResponse(response: ItemResponse): Promise<void> {
    await assertWritable(response.auditId);
    const actor = currentActor();
    const next = normalizeResponse({
      ...response,
      updatedByUserId: actor.userId,
      updatedByEmail: actor.email,
      updatedByName: actor.name,
    });
    await db.responses.put(next);
    await enqueue('audit_responses', next.id, next.auditId);
    const audit = await this.getAudit(next.auditId);
    if (audit) {
      const status = audit.status === 'Draft' ? 'In Progress' : audit.status;
      await db.audits.put(stampAudit({ ...audit, status, updatedAt: nowIso() }));
      await refreshFollowUp({ ...audit, status });
    }
    await writeLog(next.auditId, 'item-edit', `Item ${next.itemNumber} updated.`);
  }

  async saveResponses(responses: ItemResponse[]): Promise<void> {
    if (!responses.length) return;
    await assertWritable(responses[0].auditId);
    const actor = currentActor();
    const next = responses.map((response) =>
      normalizeResponse({
        ...response,
        updatedByUserId: actor.userId,
        updatedByEmail: actor.email,
        updatedByName: actor.name,
      }),
    );
    await db.responses.bulkPut(next);
    for (const response of next) {
      await enqueue('audit_responses', response.id, response.auditId);
      await writeLog(response.auditId, 'item-edit', `Item ${response.itemNumber} updated.`);
    }
  }

  async listPhotos(auditId: string): Promise<PhotoRecord[]> {
    const photos = (await db.photos.where('auditId').equals(auditId).toArray()) as unknown as StoredPhoto[];
    return photos
      .map(photoFromStored)
      .sort((a, b) => a.itemNumber - b.itemNumber || a.createdAt.localeCompare(b.createdAt));
  }

  async savePhoto(photo: PhotoRecord): Promise<void> {
    await assertWritable(photo.auditId);
    const actor = currentActor();
    const next = normalizePhoto({
      ...photo,
      createdByUserId: photo.createdByUserId || actor.userId,
      createdByEmail: photo.createdByEmail || actor.email,
      createdByName: photo.createdByName || actor.name,
    });
    const stored = await photoToStored(next);
    await db.photos.put(stored as unknown as PhotoRecord);
    await enqueue('audit_photos', next.id, next.auditId);
    await writeLog(next.auditId, 'photo', `Photo ${next.filename} saved for item ${next.itemNumber}.`);
  }

  async deletePhoto(id: string): Promise<void> {
    const photo = await db.photos.get(id);
    if (photo) await assertWritable(photo.auditId);
    await db.photos.delete(id);
    await enqueue('audit_photos', id);
    if (photo) await writeLog(photo.auditId, 'photo-delete', `Photo ${photo.filename} removed.`);
  }

  async replaceBundle(bundle: AuditBundle): Promise<void> {
    const audit = stampAudit(bundle.audit);
    // Convert file bytes before the transaction opens (awaiting non-IndexedDB work inside it closes it).
    const storedPhotos = await Promise.all(bundle.photos.map(photoToStored));
    const storedAttachments = await Promise.all((bundle.docAttachments ?? []).map(attachmentToStored));
    await db.transaction(
      'rw',
      [
        db.audits,
        db.responses,
        db.photos,
        db.documentationItems,
        db.docAttachments,
        db.qrReviews,
        db.followUps,
      ],
      async () => {
        await db.audits.put(audit);
        await db.responses.where('auditId').equals(audit.id).delete();
        await db.photos.where('auditId').equals(audit.id).delete();
        await db.documentationItems.where('auditId').equals(audit.id).delete();
        await db.docAttachments.where('auditId').equals(audit.id).delete();
        await db.qrReviews.delete(audit.id);
        await db.followUps.where('auditId').equals(audit.id).delete();
        if (bundle.responses.length) await db.responses.bulkPut(bundle.responses.map(normalizeResponse));
        if (storedPhotos.length) await db.photos.bulkPut(storedPhotos as unknown as PhotoRecord[]);
        if (bundle.documentationItems?.length) {
          await db.documentationItems.bulkPut(bundle.documentationItems);
        }
        if (bundle.docAttachments?.length) {
          await db.docAttachments.bulkPut(storedAttachments as unknown as DocAttachment[]);
        }
        if (bundle.qrReview) await db.qrReviews.put(bundle.qrReview);
        if (bundle.followUp) await db.followUps.put(normalizeFollowUp(bundle.followUp));
      },
    );
    await ensureAuditModules(audit);
    if (!audit.isSample) await enqueue('audits', audit.id, audit.id);
  }

  async listDocumentationItems(auditId: string): Promise<DocumentationItem[]> {
    const items = await db.documentationItems.where('auditId').equals(auditId).toArray();
    return items.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  }

  async saveDocumentationItem(item: DocumentationItem): Promise<void> {
    await assertWritable(item.auditId);
    await db.documentationItems.put(item);
    await enqueue('documentation_items', item.id, item.auditId);
  }

  async deleteDocumentationItem(id: string): Promise<void> {
    const item = await db.documentationItems.get(id);
    if (item) await assertWritable(item.auditId);
    await db.documentationItems.delete(id);
    await db.docAttachments.where('documentationItemId').equals(id).delete();
    await enqueue('documentation_items', id);
  }

  async listDocAttachments(auditId: string): Promise<DocAttachment[]> {
    const rows = (await db.docAttachments.where('auditId').equals(auditId).toArray()) as unknown as StoredAttachment[];
    return rows.map(attachmentFromStored);
  }

  async saveDocAttachment(attachment: DocAttachment): Promise<void> {
    await assertWritable(attachment.auditId);
    const stored = await attachmentToStored(attachment);
    await db.docAttachments.put(stored as unknown as DocAttachment);
    await enqueue('doc_attachments', attachment.id, attachment.auditId);
  }

  async deleteDocAttachment(id: string): Promise<void> {
    const attachment = await db.docAttachments.get(id);
    if (attachment) await assertWritable(attachment.auditId);
    await db.docAttachments.delete(id);
    await enqueue('doc_attachments', id);
  }

  async getQrReview(auditId: string): Promise<QrReview | null> {
    return (await db.qrReviews.get(auditId)) ?? null;
  }

  async saveQrReview(review: QrReview): Promise<void> {
    await assertWritable(review.auditId);
    await db.qrReviews.put(review);
    await enqueue('qr_reviews', review.auditId, review.auditId);
  }

  async getFollowUp(auditId: string): Promise<FollowUpRecord | null> {
    const row = await db.followUps.where('auditId').equals(auditId).first();
    return row ? normalizeFollowUp(row) : null;
  }

  async listFollowUps(): Promise<FollowUpRecord[]> {
    const rows = await db.followUps.toArray();
    return rows.map(normalizeFollowUp);
  }

  async saveFollowUp(followUp: FollowUpRecord): Promise<void> {
    await db.followUps.put(normalizeFollowUp(followUp));
    await enqueue('follow_ups', followUp.id, followUp.auditId);
  }

  async listSyncQueue(): Promise<SyncQueueItem[]> {
    return db.syncQueue.toArray();
  }

  async clearSyncQueue(ids: string[]): Promise<void> {
    if (ids.length) await db.syncQueue.bulkDelete(ids);
    if (ids.length) notifyQueueChanged();
  }

  async purgeSampleSyncQueue(): Promise<void> {
    try {
      const queue = await db.syncQueue.toArray();
      if (!queue.length) return;
      const audits = await db.audits.toArray();
      const sampleIds = new Set<string>(KNOWN_SAMPLE_AUDIT_IDS);
      for (const a of audits) {
        if (a.isSample || isKnownSampleAuditId(a.id)) sampleIds.add(a.id);
      }
      const sampleChildIds = new Set<string>();
      for (const sid of sampleIds) {
        const [resps, photos, docs, atts, fups, logs] = await Promise.all([
          db.responses.where('auditId').equals(sid).primaryKeys(),
          db.photos.where('auditId').equals(sid).primaryKeys(),
          db.documentationItems.where('auditId').equals(sid).primaryKeys(),
          db.docAttachments.where('auditId').equals(sid).primaryKeys(),
          db.followUps.where('auditId').equals(sid).primaryKeys(),
          db.auditLogs.where('auditId').equals(sid).primaryKeys(),
        ]);
        for (const id of [...resps, ...photos, ...docs, ...atts, ...fups, ...logs]) {
          sampleChildIds.add(String(id));
        }
      }
      const toRemove = queue
        .filter(
          (item) =>
            sampleIds.has(item.entityId) ||
            sampleChildIds.has(item.entityId) ||
            isKnownSampleAuditId(item.entityId),
        )
        .map((item) => item.id);
      if (toRemove.length) await db.syncQueue.bulkDelete(toRemove);
    } catch {
      // Ignore cleanup errors so local usage is never interrupted.
    }
  }

  async listAuditLogs(auditId?: string): Promise<AuditLogEntry[]> {
    const rows = auditId
      ? await db.auditLogs.where('auditId').equals(auditId).toArray()
      : await db.auditLogs.toArray();
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async appendAuditLog(entry: AuditLogEntry): Promise<void> {
    await db.auditLogs.put(entry);
    await enqueue('audit_logs', entry.id, entry.auditId);
  }

  async listIssueReports(): Promise<IssueReport[]> {
    const rows = ((await db.issueReports.toArray()) as unknown as StoredIssueReport[]).map(issueFromStored);
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveIssueReport(report: IssueReport): Promise<void> {
    const stored = await issueToStored(report);
    await db.issueReports.put(stored as unknown as IssueReport);
    await enqueue('issue_reports', report.id);
  }

  async markPhotoSynced(id: string, syncedAt: string): Promise<void> {
    const photo = (await db.photos.get(id)) as unknown as StoredPhoto | undefined;
    if (!photo) return;
    const stored = await photoToStored(photoFromStored(photo));
    await db.photos.put({ ...stored, syncedAt } as unknown as PhotoRecord);
  }

  async markAttachmentSynced(id: string, syncedAt: string): Promise<void> {
    const attachment = (await db.docAttachments.get(id)) as unknown as StoredAttachment | undefined;
    if (!attachment) return;
    const stored = await attachmentToStored(attachmentFromStored(attachment));
    await db.docAttachments.put({ ...stored, syncedAt } as unknown as DocAttachment);
  }

  async markIssueSynced(id: string, syncedAt: string): Promise<void> {
    const report = (await db.issueReports.get(id)) as unknown as StoredIssueReport | undefined;
    if (!report) return;
    const stored = await issueToStored(issueFromStored(report));
    await db.issueReports.put({ ...stored, syncedAt } as unknown as IssueReport);
  }
}

/**
 * Writes an audit bundle that came FROM the cloud. Unlike replaceBundle it never stamps the
 * current auditor, never enqueues a sync item and never writes audit log rows, so a pulled
 * audit does not look like a new local change. Local photo/attachment bytes are kept when the
 * cloud copy could not be downloaded, and the local-only GPS site check-in is preserved.
 */
export async function saveRemoteBundle(bundle: AuditBundle): Promise<void> {
  const existing = await db.audits.get(bundle.audit.id);
  const audit: AuditMeta = normalizeAudit({
    ...bundle.audit,
    siteCheckIn: bundle.audit.siteCheckIn ?? existing?.siteCheckIn ?? null,
  });
  const localPhotos = (await db.photos.where('auditId').equals(audit.id).toArray()) as unknown as StoredPhoto[];
  const localAttachments = (await db.docAttachments
    .where('auditId')
    .equals(audit.id)
    .toArray()) as unknown as StoredAttachment[];
  const isEmpty = (data: ArrayBuffer | Uint8Array | undefined) => !data || data.byteLength === 0;
  const storedPhotos: StoredPhoto[] = [];
  for (const photo of bundle.photos) {
    const stored = await photoToStored(photo);
    if (isEmpty(stored.blobData)) {
      const keep = localPhotos.find((row) => row.id === photo.id);
      if (keep) storedPhotos.push(keep);
      continue;
    }
    storedPhotos.push(stored);
  }
  const storedAttachments: StoredAttachment[] = [];
  for (const attachment of bundle.docAttachments ?? []) {
    const stored = await attachmentToStored(attachment);
    if (isEmpty(stored.blobData)) {
      const keep = localAttachments.find((row) => row.id === attachment.id);
      if (keep) storedAttachments.push(keep);
      continue;
    }
    storedAttachments.push(stored);
  }
  await db.transaction(
    'rw',
    [db.audits, db.responses, db.photos, db.documentationItems, db.docAttachments, db.qrReviews, db.followUps],
    async () => {
      await db.audits.put(audit);
      await db.responses.where('auditId').equals(audit.id).delete();
      await db.photos.where('auditId').equals(audit.id).delete();
      await db.documentationItems.where('auditId').equals(audit.id).delete();
      await db.docAttachments.where('auditId').equals(audit.id).delete();
      await db.qrReviews.delete(audit.id);
      await db.followUps.where('auditId').equals(audit.id).delete();
      if (bundle.responses.length) await db.responses.bulkPut(bundle.responses.map(normalizeResponse));
      if (storedPhotos.length) await db.photos.bulkPut(storedPhotos as unknown as PhotoRecord[]);
      if (bundle.documentationItems?.length) await db.documentationItems.bulkPut(bundle.documentationItems);
      if (storedAttachments.length) await db.docAttachments.bulkPut(storedAttachments as unknown as DocAttachment[]);
      if (bundle.qrReview) await db.qrReviews.put(bundle.qrReview);
      if (bundle.followUp) await db.followUps.put(normalizeFollowUp(bundle.followUp));
    },
  );
}

/** Reads a local bundle WITHOUT ensureAuditModules, so comparing it never writes or queues anything. */
export async function readBundleReadOnly(id: string): Promise<AuditBundle | null> {
  const audit = await auditRepository.getAudit(id);
  if (!audit) return null;
  const [responses, photos, documentationItems, docAttachments, qrReview, followUp] = await Promise.all([
    auditRepository.listResponses(id),
    auditRepository.listPhotos(id),
    auditRepository.listDocumentationItems(id),
    auditRepository.listDocAttachments(id),
    auditRepository.getQrReview(id),
    auditRepository.getFollowUp(id),
  ]);
  return { audit, responses, photos, documentationItems, docAttachments, qrReview, followUp };
}

export interface PendingSyncInfo {
  /** Number of queued local changes (sample audit changes are never counted). */
  count: number;
  /** Audit ids that have queued local changes. */
  auditIds: string[];
  /** True when at least one queued change could not be linked to a specific audit. */
  hasUnattributed: boolean;
}

/** Works out which local changes are still waiting to back up, and which audits they belong to. */
export async function getPendingSyncInfo(): Promise<PendingSyncInfo> {
  await auditRepository.purgeSampleSyncQueue();
  const queue = (await db.syncQueue.toArray()) as Array<SyncQueueItem & { auditId?: string }>;
  const auditIds = new Set<string>();
  let hasUnattributed = false;
  let count = 0;
  for (const item of queue) {
    count += 1;
    if (item.entity === 'issue_reports') continue;
    if (item.auditId) {
      auditIds.add(item.auditId);
      continue;
    }
    if (item.entity === 'audits' || item.entity === 'qr_reviews') {
      auditIds.add(item.entityId);
      continue;
    }
    let found: string | undefined;
    if (item.entity === 'audit_photos') found = (await db.photos.get(item.entityId))?.auditId;
    else if (item.entity === 'doc_attachments') found = (await db.docAttachments.get(item.entityId))?.auditId;
    else if (item.entity === 'documentation_items') found = (await db.documentationItems.get(item.entityId))?.auditId;
    if (!found && item.entityId.includes(':')) {
      const prefix = item.entityId.slice(0, item.entityId.lastIndexOf(':'));
      if (await db.audits.get(prefix)) found = prefix;
    }
    if (found) auditIds.add(found);
    else hasUnattributed = true;
  }
  return { count, auditIds: [...auditIds], hasUnattributed };
}

export const auditRepository: AuditRepository = new IndexedDbAuditRepository();
export { db as auditDatabase };

export async function unlockAudit(auditId: string, reason: string): Promise<AuditMeta> {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error('Enter a written reason before reopening this audit.');
  const role = currentRole();
  if (role !== 'local' && role !== 'admin') {
    throw new Error('Only a TWE admin can reopen a locked audit.');
  }
  const audit = await auditRepository.getAudit(auditId);
  if (!audit) throw new Error('This audit could not be found on this device.');
  const next: AuditMeta = {
    ...audit,
    status: 'In Progress',
    lockedAt: '',
    lockedBy: '',
    updatedAt: nowIso(),
  };
  await db.audits.put(stampAudit(next));
  await enqueue('audits', auditId);
  await writeLog(auditId, 'unlocked', 'Audit reopened for editing.', trimmed);
  return (await auditRepository.getAudit(auditId))!;
}
