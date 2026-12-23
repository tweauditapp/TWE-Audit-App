import Dexie, { type Table } from 'dexie';
import { DOCUMENTATION_TEMPLATES } from '../data/documentation';
import { emptyQrReview } from '../data/qr';
import { nowIso } from '../lib/dates';
import { buildFollowUpSchedule } from '../lib/followUp';
import { scoreAudit } from '../lib/scoring';
import type {
  AuditBundle,
  AuditMeta,
  DocAttachment,
  DocumentationItem,
  FollowUpRecord,
  ItemResponse,
  PhotoRecord,
  QrReview,
  SyncQueueItem,
} from '../types';
import { normalizeAudit } from '../types';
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
  }
}

const db = new TweAuditDatabase();

async function enqueue(entity: string, entityId: string): Promise<void> {
  try {
    await db.syncQueue.put({
      id: `${entity}:${entityId}`,
      entity,
      entityId,
      updatedAt: nowIso(),
    });
  } catch {
    // Local storage must keep working even if the sync queue cannot be written.
  }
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

  const followUp = await db.followUps.where('auditId').equals(audit.id).first();
  if (!followUp) {
    const responses = await db.responses.where('auditId').equals(audit.id).toArray();
    const photos = await db.photos.where('auditId').equals(audit.id).toArray();
    const score = scoreAudit(audit, responses, photos);
    await db.followUps.put(
      buildFollowUpSchedule(audit.id, audit.centreName, audit.auditDate, score.percent),
    );
  }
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
    const next = normalizeAudit(audit);
    await db.audits.put(next);
    await ensureAuditModules(next);
    await enqueue('audits', next.id);
  }

  async deleteAudit(id: string): Promise<void> {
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
    await enqueue('audits', id);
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
    return db.responses.where('auditId').equals(auditId).toArray();
  }

  async saveResponse(response: ItemResponse): Promise<void> {
    await db.responses.put(response);
    await enqueue('audit_responses', response.id);
  }

  async saveResponses(responses: ItemResponse[]): Promise<void> {
    await db.responses.bulkPut(responses);
    for (const response of responses) {
      await enqueue('audit_responses', response.id);
    }
  }

  async listPhotos(auditId: string): Promise<PhotoRecord[]> {
    const photos = await db.photos.where('auditId').equals(auditId).toArray();
    return photos.sort((a, b) => a.itemNumber - b.itemNumber || a.createdAt.localeCompare(b.createdAt));
  }

  async savePhoto(photo: PhotoRecord): Promise<void> {
    await db.photos.put(photo);
    await enqueue('audit_photos', photo.id);
  }

  async deletePhoto(id: string): Promise<void> {
    await db.photos.delete(id);
    await enqueue('audit_photos', id);
  }

  async replaceBundle(bundle: AuditBundle): Promise<void> {
    const audit = normalizeAudit(bundle.audit);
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
        if (bundle.responses.length) await db.responses.bulkPut(bundle.responses);
        if (bundle.photos.length) await db.photos.bulkPut(bundle.photos);
        if (bundle.documentationItems?.length) {
          await db.documentationItems.bulkPut(bundle.documentationItems);
        }
        if (bundle.docAttachments?.length) {
          await db.docAttachments.bulkPut(bundle.docAttachments);
        }
        if (bundle.qrReview) await db.qrReviews.put(bundle.qrReview);
        if (bundle.followUp) await db.followUps.put(bundle.followUp);
      },
    );
    await ensureAuditModules(audit);
    await enqueue('audits', audit.id);
  }

  async listDocumentationItems(auditId: string): Promise<DocumentationItem[]> {
    const items = await db.documentationItems.where('auditId').equals(auditId).toArray();
    return items.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
  }

  async saveDocumentationItem(item: DocumentationItem): Promise<void> {
    await db.documentationItems.put(item);
    await enqueue('documentation_items', item.id);
  }

  async deleteDocumentationItem(id: string): Promise<void> {
    await db.documentationItems.delete(id);
    await db.docAttachments.where('documentationItemId').equals(id).delete();
    await enqueue('documentation_items', id);
  }

  async listDocAttachments(auditId: string): Promise<DocAttachment[]> {
    return db.docAttachments.where('auditId').equals(auditId).toArray();
  }

  async saveDocAttachment(attachment: DocAttachment): Promise<void> {
    await db.docAttachments.put(attachment);
    await enqueue('documentation_items', attachment.documentationItemId);
  }

  async deleteDocAttachment(id: string): Promise<void> {
    await db.docAttachments.delete(id);
  }

  async getQrReview(auditId: string): Promise<QrReview | null> {
    return (await db.qrReviews.get(auditId)) ?? null;
  }

  async saveQrReview(review: QrReview): Promise<void> {
    await db.qrReviews.put(review);
    await enqueue('qr_reviews', review.auditId);
  }

  async getFollowUp(auditId: string): Promise<FollowUpRecord | null> {
    return (await db.followUps.where('auditId').equals(auditId).first()) ?? null;
  }

  async listFollowUps(): Promise<FollowUpRecord[]> {
    return db.followUps.toArray();
  }

  async saveFollowUp(followUp: FollowUpRecord): Promise<void> {
    await db.followUps.put(followUp);
    await enqueue('follow_ups', followUp.id);
  }

  async listSyncQueue(): Promise<SyncQueueItem[]> {
    return db.syncQueue.toArray();
  }

  async clearSyncQueue(ids: string[]): Promise<void> {
    if (ids.length) await db.syncQueue.bulkDelete(ids);
  }
}

export const auditRepository: AuditRepository = new IndexedDbAuditRepository();
export { db as auditDatabase };
