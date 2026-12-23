import type { Penalty, RiskControl, SectionId } from './data/checklist';

export type AuditStatus = 'Draft' | 'Completed' | 'Exported';
export type AuditType = 'Annual' | 'Out-of-Cycle' | 'Follow-Up';
export type ActionPlanStatus = 'Pending' | 'Received' | 'Overdue';
export type MeetingStatus = 'Scheduled' | 'Completed' | 'Overdue';
export type DocumentationCategory = 'calibration' | 'qualification' | 'sop' | 'other';

export interface AuditMeta {
  id: string;
  centreName: string;
  auditDate: string;
  documentNumber: string;
  auditorName: string;
  personnelPresent: string;
  preparedFor: string;
  auditType: AuditType;
  status: AuditStatus;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
  sectionDeductionOverrides: Partial<Record<SectionId, number>>;
  signOffNames: string;
}

export interface ItemResponse {
  id: string;
  auditId: string;
  itemNumber: number;
  riskControl: RiskControl | '';
  penalty: Penalty | '';
  details: string;
  recommendation: string;
  updatedAt: string;
}

export interface PhotoRecord {
  id: string;
  auditId: string;
  itemNumber: number;
  filename: string;
  caption: string;
  mimeType: string;
  blob: Blob;
  createdAt: string;
}

export interface DocumentationItem {
  id: string;
  auditId: string;
  category: DocumentationCategory;
  title: string;
  relatedItemNumbers: number[];
  lastDate: string;
  nextDueDate: string;
  notes: string;
  updatedAt: string;
}

export interface DocAttachment {
  id: string;
  auditId: string;
  documentationItemId: string;
  filename: string;
  mimeType: string;
  blob: Blob;
  createdAt: string;
}

export type QrCategoryId =
  | 'dataCapturing'
  | 'procedures'
  | 'rfasop003'
  | 'selection'
  | 'interpretation'
  | 'timeTrial';

export interface QrCategoryResult {
  requiringAttention: number;
  casesReviewed: number;
  comments: string;
}

export interface QrReview {
  auditId: string;
  dateRange: string;
  categories: Record<QrCategoryId, QrCategoryResult>;
  updatedAt: string;
}

export interface FollowUpMeeting {
  id: string;
  date: string;
  status: MeetingStatus;
}

export interface FollowUpRecord {
  id: string;
  auditId: string;
  centreName: string;
  actionPlanDueDate: string;
  actionPlanStatus: ActionPlanStatus;
  meetings: FollowUpMeeting[];
  updatedAt: string;
}

export interface SyncQueueItem {
  id: string;
  entity: string;
  entityId: string;
  updatedAt: string;
}

export interface AuditBundle {
  audit: AuditMeta;
  responses: ItemResponse[];
  photos: PhotoRecord[];
  documentationItems: DocumentationItem[];
  docAttachments: DocAttachment[];
  qrReview: QrReview | null;
  followUp: FollowUpRecord | null;
}

export function responseId(auditId: string, itemNumber: number): string {
  return `${auditId}:${itemNumber}`;
}

export function normalizeAudit(audit: AuditMeta): AuditMeta {
  return {
    ...audit,
    preparedFor: audit.preparedFor ?? '',
    signOffNames: audit.signOffNames ?? 'Tamryn Idsardi, Daleen Schoombee',
    sectionDeductionOverrides: audit.sectionDeductionOverrides ?? {},
  };
}
