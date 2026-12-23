import type { Penalty, RiskControl, SectionId } from './data/checklist';

export type AuditStatus = 'Draft' | 'In Progress' | 'Completed' | 'Exported';
export type AuditType = 'Annual' | 'Out-of-Cycle' | 'Follow-Up';
export type ActionPlanStatus = 'Pending' | 'Received' | 'Overdue';
export type MeetingStatus = 'Scheduled' | 'Completed' | 'Rescheduled' | 'Overdue';
export type DocumentationCategory = 'calibration' | 'qualification' | 'sop' | 'other';
export type UserRole = 'admin' | 'auditor';
export type IssueCategory =
  | 'Bug / Broken button'
  | 'Scoring / Formula'
  | 'Export (Excel/Word)'
  | 'Photos / Offline'
  | 'Suggestion';


export type CheckInStatus = 'verified' | 'outside' | 'unverified_centre' | 'unavailable';

export interface SiteCheckIn {
  status: CheckInStatus;
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  distanceMeters: number | null;
  allowedRadiusMeters: number | null;
  checkedInAt: string;
  reason: string;
  centrePinConfidence: 'exact' | 'approximate' | 'unverified' | 'custom';
}

export interface ActorStamp {
  userId: string;
  email: string;
  name: string;
}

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
  isArchived: boolean;
  lockedAt: string;
  lockedBy: string;
  createdByUserId: string;
  updatedByUserId: string;
  createdByEmail: string;
  updatedByEmail: string;
  createdByName: string;
  updatedByName: string;
  siteCheckIn?: SiteCheckIn | null;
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
  detailsFromQr: boolean;
  updatedByUserId: string;
  updatedByEmail: string;
  updatedByName: string;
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
  createdByUserId: string;
  createdByEmail: string;
  createdByName: string;
  syncedAt: string;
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
  syncedAt: string;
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
  dateManuallyEdited: boolean;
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

export interface AuditLogEntry {
  id: string;
  auditId: string;
  action: string;
  detail: string;
  reason: string;
  createdAt: string;
  userId: string;
  email: string;
  name: string;
}

export interface IssueReport {
  id: string;
  category: IssueCategory;
  tryingToDo: string;
  happenedInstead: string;
  screenshotName: string;
  screenshotMimeType: string;
  screenshotBlob: Blob | null;
  route: string;
  centreName: string;
  auditId: string;
  itemNumber: number | null;
  online: boolean;
  appVersion: string;
  userAgent: string;
  createdAt: string;
  createdByUserId: string;
  createdByEmail: string;
  createdByName: string;
  syncedAt: string;
}

export interface CachedIdentity {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  cachedAt: string;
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

export function emptyActor(): ActorStamp {
  return { userId: '', email: '', name: '' };
}

export function normalizeAudit(audit: AuditMeta): AuditMeta {
  return {
    ...audit,
    preparedFor: audit.preparedFor ?? '',
    signOffNames: audit.signOffNames ?? 'Tamryn Idsardi, Daleen Schoombee',
    sectionDeductionOverrides: audit.sectionDeductionOverrides ?? {},
    isArchived: Boolean(audit.isArchived),
    lockedAt: audit.lockedAt ?? '',
    lockedBy: audit.lockedBy ?? '',
    createdByUserId: audit.createdByUserId ?? '',
    updatedByUserId: audit.updatedByUserId ?? '',
    createdByEmail: audit.createdByEmail ?? '',
    updatedByEmail: audit.updatedByEmail ?? '',
    createdByName: audit.createdByName ?? '',
    updatedByName: audit.updatedByName ?? '',
  };
}

export function normalizeResponse(response: ItemResponse): ItemResponse {
  return {
    ...response,
    detailsFromQr: Boolean(response.detailsFromQr),
    updatedByUserId: response.updatedByUserId ?? '',
    updatedByEmail: response.updatedByEmail ?? '',
    updatedByName: response.updatedByName ?? '',
  };
}

export function normalizePhoto(photo: PhotoRecord): PhotoRecord {
  return {
    ...photo,
    createdByUserId: photo.createdByUserId ?? '',
    createdByEmail: photo.createdByEmail ?? '',
    createdByName: photo.createdByName ?? '',
    syncedAt: photo.syncedAt ?? '',
  };
}

export function normalizeAttachment(attachment: DocAttachment): DocAttachment {
  return {
    ...attachment,
    syncedAt: attachment.syncedAt ?? '',
  };
}

export function normalizeFollowUp(followUp: FollowUpRecord): FollowUpRecord {
  return {
    ...followUp,
    meetings: (followUp.meetings ?? []).map((meeting) => ({
      ...meeting,
      dateManuallyEdited: Boolean(meeting.dateManuallyEdited),
      status: meeting.status ?? 'Scheduled',
    })),
  };
}

export function isAuditLocked(audit: AuditMeta): boolean {
  return Boolean(audit.lockedAt) || audit.status === 'Completed' || audit.status === 'Exported';
}

export function isAuditDeletable(audit: AuditMeta): boolean {
  return !isAuditLocked(audit) && (audit.status === 'Draft' || audit.status === 'In Progress');
}
