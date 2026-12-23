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

/**
 * Persistence boundary for audits. v2 uses IndexedDB.
 * Cloud sync sits beside this interface and never replaces local storage.
 */
export interface AuditRepository {
  listAudits(): Promise<AuditMeta[]>;
  getAudit(id: string): Promise<AuditMeta | null>;
  saveAudit(audit: AuditMeta): Promise<void>;
  deleteAudit(id: string): Promise<void>;
  archiveAudit(id: string, archived?: boolean): Promise<void>;
  getBundle(id: string): Promise<AuditBundle | null>;
  listResponses(auditId: string): Promise<ItemResponse[]>;
  saveResponse(response: ItemResponse): Promise<void>;
  saveResponses(responses: ItemResponse[]): Promise<void>;
  listPhotos(auditId: string): Promise<PhotoRecord[]>;
  savePhoto(photo: PhotoRecord): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  replaceBundle(bundle: AuditBundle): Promise<void>;
  listDocumentationItems(auditId: string): Promise<DocumentationItem[]>;
  saveDocumentationItem(item: DocumentationItem): Promise<void>;
  deleteDocumentationItem(id: string): Promise<void>;
  listDocAttachments(auditId: string): Promise<DocAttachment[]>;
  saveDocAttachment(attachment: DocAttachment): Promise<void>;
  deleteDocAttachment(id: string): Promise<void>;
  getQrReview(auditId: string): Promise<QrReview | null>;
  saveQrReview(review: QrReview): Promise<void>;
  getFollowUp(auditId: string): Promise<FollowUpRecord | null>;
  listFollowUps(): Promise<FollowUpRecord[]>;
  saveFollowUp(followUp: FollowUpRecord): Promise<void>;
  listSyncQueue(): Promise<SyncQueueItem[]>;
  clearSyncQueue(ids: string[]): Promise<void>;
  purgeSampleSyncQueue(): Promise<void>;
  listAuditLogs(auditId?: string): Promise<AuditLogEntry[]>;
  appendAuditLog(entry: AuditLogEntry): Promise<void>;
  listIssueReports(): Promise<IssueReport[]>;
  saveIssueReport(report: IssueReport): Promise<void>;
  markPhotoSynced(id: string, syncedAt: string): Promise<void>;
  markAttachmentSynced(id: string, syncedAt: string): Promise<void>;
  markIssueSynced(id: string, syncedAt: string): Promise<void>;
}
