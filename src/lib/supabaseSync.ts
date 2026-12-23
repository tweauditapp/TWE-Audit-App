import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { TWE_CENTRES } from '../data/centres';
import { auditRepository, isKnownSampleAuditId } from '../storage/indexedDbRepository';
import type { AuditBundle, CachedIdentity, UserRole } from '../types';
import {
  cacheIdentity,
  clearCachedIdentity,
  readCachedIdentity,
} from './identity';

export type SyncStatusLabel =
  | 'Local Only (No Cloud Keys)'
  | 'Sign in to sync'
  | 'Offline (Saved locally)'
  | 'Syncing...'
  | 'Sync Error'
  | 'Synced';

export interface SyncSnapshot {
  configured: boolean;
  signedIn: boolean;
  status: SyncStatusLabel;
  statusText: string;
  queued: number;
  lastSyncedAt: string | null;
  lastError: string;
  identity: CachedIdentity | null;
}

const LAST_SYNC_KEY = 'twe-audit-last-sync';
const listeners = new Set<(snapshot: SyncSnapshot) => void>();

let client: SupabaseClient | null | undefined;
let syncing = false;
let lastError = '';
let authReady: Promise<void> | null = null;

function envValue(name: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  const value = import.meta.env[name];
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (name === 'VITE_SUPABASE_URL' && trimmed) {
    try {
      return new URL(trimmed).origin;
    } catch {
      return trimmed.replace(/\/(rest|auth|storage)\/v1\/?$/i, '').replace(/\/+$/, '');
    }
  }
  return trimmed;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(envValue('VITE_SUPABASE_URL') && envValue('VITE_SUPABASE_ANON_KEY'));
}

export function extractErrorMessage(error: unknown, fallback: string): string {
  if (!error) return fallback;
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  const message = (error as { message?: string })?.message;
  if (typeof message === 'string' && message.trim()) return message;
  return fallback;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (!isSupabaseConfigured()) {
    client = null;
    return null;
  }
  try {
    client = createClient(envValue('VITE_SUPABASE_URL'), envValue('VITE_SUPABASE_ANON_KEY'), {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  } catch (error) {
    lastError = extractErrorMessage(error, 'Could not start the Supabase client.');
    client = null;
  }
  return client;
}

async function loadProfile(user: User): Promise<CachedIdentity> {
  const supabase = getSupabaseClient();
  let role: UserRole = 'auditor';
  let name = (user.user_metadata?.full_name as string | undefined) || user.email || 'Auditor';
  if (supabase) {
    const { data } = await supabase
      .from('profiles')
      .select('email, full_name, role')
      .eq('id', user.id)
      .maybeSingle();
    if (data?.role === 'admin' || data?.role === 'auditor') role = data.role;
    if (data?.full_name) name = data.full_name;
  }
  const identity: CachedIdentity = {
    userId: user.id,
    email: user.email || '',
    name,
    role,
    cachedAt: new Date().toISOString(),
  };
  cacheIdentity(identity);
  return identity;
}

export async function restoreAuthSession(): Promise<CachedIdentity | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return readCachedIdentity();
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) {
    try {
      return await loadProfile(data.session.user);
    } catch {
      return readCachedIdentity();
    }
  }
  // No live session (offline, expired refresh while offline, or storage cleared by the browser).
  // Keep the cached auditor signed in so site work is never blocked; only explicit Sign out clears it.
  return readCachedIdentity();
}

export async function signInWithPassword(email: string, password: string): Promise<CachedIdentity> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud keys are not configured on this build.');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(extractErrorMessage(error, 'Sign in failed.'));
  if (!data.user) throw new Error('Sign in failed.');
  const identity = await loadProfile(data.user);
  await emit();
  return identity;
}

export interface SignUpResult {
  identity: CachedIdentity | null;
  needsEmailConfirm: boolean;
}

export async function signUpWithPassword(email: string, password: string, fullName: string): Promise<SignUpResult> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Cloud keys are not configured on this build.');
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { full_name: fullName.trim() } },
  });
  if (error) throw new Error(extractErrorMessage(error, 'Could not create the account.'));
  if (data.session?.user) {
    const identity = await loadProfile(data.session.user);
    await emit();
    return { identity, needsEmailConfirm: false };
  }
  return { identity: null, needsEmailConfirm: true };
}

export async function signOut(): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) await supabase.auth.signOut();
  clearCachedIdentity();
  await emit();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('twe-auth-changed'));
}

function formatSyncTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-ZA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function currentSnapshot(): Promise<SyncSnapshot> {
  const queued = (await auditRepository.listSyncQueue()).length;
  const configured = isSupabaseConfigured();
  const identity = readCachedIdentity();
  const signedIn = Boolean(identity);
  const lastSyncedAt = localStorage.getItem(LAST_SYNC_KEY);
  let status: SyncStatusLabel = 'Local Only (No Cloud Keys)';
  let statusText = 'Local Only (No Cloud Keys)';

  if (!configured) {
    status = 'Local Only (No Cloud Keys)';
    statusText = 'Local Only (No Cloud Keys)';
  } else if (!signedIn) {
    status = 'Sign in to sync';
    statusText = 'Sign in to sync';
  } else if (syncing) {
    status = 'Syncing...';
    statusText = 'Syncing...';
  } else if (lastError) {
    status = 'Sync Error';
    statusText = `Sync Error: ${lastError}`;
  } else if (!navigator.onLine) {
    status = 'Offline (Saved locally)';
    statusText = `Offline (Saved locally, ${queued} pending)`;
  } else if (!lastSyncedAt) {
    status = 'Sign in to sync';
    statusText = signedIn ? 'Signed in. Sync has not completed yet.' : 'Sign in to sync';
  } else if (queued > 0) {
    status = 'Offline (Saved locally)';
    statusText = `Offline (Saved locally, ${queued} pending)`;
  } else {
    status = 'Synced';
    statusText = `Synced ✓ ${formatSyncTime(lastSyncedAt)}`;
  }

  return {
    configured,
    signedIn,
    status,
    statusText,
    queued,
    lastSyncedAt,
    lastError,
    identity,
  };
}

async function emit(): Promise<void> {
  const snapshot = await currentSnapshot();
  listeners.forEach((listener) => listener(snapshot));
}

export function subscribeSync(listener: (snapshot: SyncSnapshot) => void): () => void {
  listeners.add(listener);
  void currentSnapshot().then(listener);
  return () => {
    listeners.delete(listener);
  };
}

function auditRow(bundle: AuditBundle) {
  return {
    id: bundle.audit.id,
    centre_name: bundle.audit.centreName,
    audit_date: bundle.audit.auditDate,
    document_number: bundle.audit.documentNumber,
    auditor_name: bundle.audit.auditorName,
    personnel_present: bundle.audit.personnelPresent,
    prepared_for: bundle.audit.preparedFor,
    audit_type: bundle.audit.auditType,
    status: bundle.audit.status,
    is_sample: bundle.audit.isSample,
    sign_off_names: bundle.audit.signOffNames,
    section_deduction_overrides: bundle.audit.sectionDeductionOverrides,
    created_at: bundle.audit.createdAt,
    updated_at: bundle.audit.updatedAt,
    is_archived: bundle.audit.isArchived,
    locked_at: bundle.audit.lockedAt || null,
    locked_by: bundle.audit.lockedBy || null,
    created_by_user_id: bundle.audit.createdByUserId || null,
    updated_by_user_id: bundle.audit.updatedByUserId || null,
    created_by_email: bundle.audit.createdByEmail,
    updated_by_email: bundle.audit.updatedByEmail,
    created_by_name: bundle.audit.createdByName,
    updated_by_name: bundle.audit.updatedByName,
  };
}

function isSampleAudit(audit: { id: string; isSample?: boolean }): boolean {
  return Boolean(audit.isSample) || isKnownSampleAuditId(audit.id);
}

async function pushBundle(
  supabase: SupabaseClient,
  bundle: AuditBundle,
  identity: CachedIdentity,
): Promise<void> {
  if (isSampleAudit(bundle.audit)) return;

  const locallyLocked =
    Boolean(bundle.audit.lockedAt) ||
    bundle.audit.status === 'Completed' ||
    bundle.audit.status === 'Exported';

  const { data: remoteAudit, error: checkError } = await supabase
    .from('audits')
    .select('id, status, locked_at')
    .eq('id', bundle.audit.id)
    .maybeSingle();
  if (checkError) throw checkError;

  const remotelyLocked = Boolean(
    remoteAudit &&
      (remoteAudit.locked_at !== null ||
        remoteAudit.status === 'Completed' ||
        remoteAudit.status === 'Exported'),
  );

  // If the audit is already locked on Supabase and the current user is not an admin,
  // RLS prevents rewriting locked audit rows or child records. Only sync follow-up schedule updates.
  if (remotelyLocked && identity.role !== 'admin') {
    if (bundle.followUp) {
      const { error } = await supabase.from('follow_ups').upsert({
        id: bundle.followUp.id,
        audit_id: bundle.followUp.auditId,
        centre_name: bundle.followUp.centreName,
        action_plan_due_date: bundle.followUp.actionPlanDueDate,
        action_plan_status: bundle.followUp.actionPlanStatus,
        meetings: bundle.followUp.meetings,
        updated_at: bundle.followUp.updatedAt,
      });
      if (error) throw error;
    }
    return;
  }

  // Step 1: Upsert the audit row unlocked ('In Progress') first if we are syncing a locally
  // completed/exported audit, so audit_is_locked(audit_id) stays false while child rows upload.
  const shouldStageUnlock = locallyLocked && !remotelyLocked;
  const initialRow = shouldStageUnlock
    ? {
        ...auditRow(bundle),
        status: 'In Progress' as const,
        locked_at: null,
        locked_by: null,
      }
    : auditRow(bundle);

  const { error: auditError } = await supabase.from('audits').upsert(initialRow);
  if (auditError) throw auditError;

  // Step 2: Upsert all child records while the audit row is unlocked.
  if (bundle.responses.length) {
    const { error } = await supabase.from('audit_responses').upsert(
      bundle.responses.map((response) => ({
        id: response.id,
        audit_id: response.auditId,
        item_number: response.itemNumber,
        risk_control: response.riskControl,
        penalty: response.penalty,
        details: response.details,
        recommendation: response.recommendation,
        updated_at: response.updatedAt,
        details_from_qr: response.detailsFromQr,
        updated_by_user_id: response.updatedByUserId || null,
        updated_by_email: response.updatedByEmail,
        updated_by_name: response.updatedByName,
      })),
    );
    if (error) throw error;
  }

  if (bundle.documentationItems.length) {
    const { error } = await supabase.from('documentation_items').upsert(
      bundle.documentationItems.map((item) => ({
        id: item.id,
        audit_id: item.auditId,
        category: item.category,
        title: item.title,
        related_item_numbers: item.relatedItemNumbers,
        last_date: item.lastDate || null,
        next_due_date: item.nextDueDate || null,
        notes: item.notes,
        updated_at: item.updatedAt,
      })),
    );
    if (error) throw error;
  }

  if (bundle.qrReview) {
    const { error } = await supabase.from('qr_reviews').upsert({
      audit_id: bundle.qrReview.auditId,
      date_range: bundle.qrReview.dateRange,
      categories: bundle.qrReview.categories,
      updated_at: bundle.qrReview.updatedAt,
    });
    if (error) throw error;
  }

  if (bundle.followUp) {
    const { error } = await supabase.from('follow_ups').upsert({
      id: bundle.followUp.id,
      audit_id: bundle.followUp.auditId,
      centre_name: bundle.followUp.centreName,
      action_plan_due_date: bundle.followUp.actionPlanDueDate,
      action_plan_status: bundle.followUp.actionPlanStatus,
      meetings: bundle.followUp.meetings,
      updated_at: bundle.followUp.updatedAt,
    });
    if (error) throw error;
  }

  for (const photo of bundle.photos) {
    const path = `${photo.auditId}/${photo.id}-${photo.filename}`;
    if (!photo.syncedAt) {
      const { error: uploadError } = await supabase.storage
        .from('audit-photos')
        .upload(path, photo.blob, { upsert: true, contentType: photo.mimeType });
      if (uploadError) throw uploadError;
    }
    const { error } = await supabase.from('audit_photos').upsert({
      id: photo.id,
      audit_id: photo.auditId,
      item_number: photo.itemNumber,
      filename: photo.filename,
      caption: photo.caption,
      mime_type: photo.mimeType,
      storage_path: path,
      created_at: photo.createdAt,
      created_by_user_id: photo.createdByUserId || null,
      created_by_email: photo.createdByEmail,
      created_by_name: photo.createdByName,
    });
    if (error) throw error;
    if (!photo.syncedAt) {
      await auditRepository.markPhotoSynced(photo.id, new Date().toISOString());
    }
  }

  for (const attachment of bundle.docAttachments) {
    const path = `${attachment.auditId}/${attachment.id}-${attachment.filename}`;
    if (!attachment.syncedAt) {
      const { error: uploadError } = await supabase.storage
        .from('audit-docs')
        .upload(path, attachment.blob, { upsert: true, contentType: attachment.mimeType });
      if (uploadError) throw uploadError;
    }
    const { error } = await supabase.from('doc_attachments').upsert({
      id: attachment.id,
      audit_id: attachment.auditId,
      documentation_item_id: attachment.documentationItemId,
      filename: attachment.filename,
      mime_type: attachment.mimeType,
      storage_path: path,
      created_at: attachment.createdAt,
    });
    if (error) throw error;
    if (!attachment.syncedAt) {
      await auditRepository.markAttachmentSynced(attachment.id, new Date().toISOString());
    }
  }

  // Step 3: Now that all responses, docs, QR reviews, photos, and attachments are uploaded,
  // lock/finalise the audit row on Supabase.
  if (shouldStageUnlock) {
    const { error: lockError } = await supabase
      .from('audits')
      .update({
        status: bundle.audit.status,
        locked_at: bundle.audit.lockedAt || null,
        locked_by: bundle.audit.lockedBy || null,
        updated_at: bundle.audit.updatedAt,
        updated_by_user_id: bundle.audit.updatedByUserId || null,
        updated_by_email: bundle.audit.updatedByEmail,
        updated_by_name: bundle.audit.updatedByName,
      })
      .eq('id', bundle.audit.id);
    if (lockError) throw lockError;
  }
}

async function pushLogsAndIssues(
  supabase: SupabaseClient,
  sampleAuditIds: Set<string>,
): Promise<void> {
  const logs = (await auditRepository.listAuditLogs()).filter(
    (entry) => !sampleAuditIds.has(entry.auditId) && !isKnownSampleAuditId(entry.auditId),
  );
  if (logs.length) {
    const { error } = await supabase.from('audit_logs').upsert(
      logs.map((entry) => ({
        id: entry.id,
        audit_id: entry.auditId,
        action: entry.action,
        detail: entry.detail,
        reason: entry.reason,
        created_at: entry.createdAt,
        user_id: entry.userId || null,
        email: entry.email,
        name: entry.name,
      })),
      { onConflict: 'id', ignoreDuplicates: true },
    );
    if (error) throw error;
  }

  const reports = await auditRepository.listIssueReports();
  for (const report of reports) {
    if (report.syncedAt) continue;
    let screenshotPath = '';
    if (report.screenshotBlob) {
      screenshotPath = `${report.id}-${report.screenshotName || 'screenshot'}`;
      const { error: uploadError } = await supabase.storage
        .from('issue-screenshots')
        .upload(screenshotPath, report.screenshotBlob, {
          upsert: true,
          contentType: report.screenshotMimeType || 'image/jpeg',
        });
      if (uploadError) throw uploadError;
    }
    const { error } = await supabase.from('issue_reports').upsert({
      id: report.id,
      category: report.category,
      trying_to_do: report.tryingToDo,
      happened_instead: report.happenedInstead,
      screenshot_path: screenshotPath,
      route: report.route,
      centre_name: report.centreName,
      audit_id: report.auditId,
      item_number: report.itemNumber,
      online: report.online,
      app_version: report.appVersion,
      user_agent: report.userAgent,
      created_at: report.createdAt,
      created_by_user_id: report.createdByUserId || null,
      created_by_email: report.createdByEmail,
      created_by_name: report.createdByName,
    });
    if (error) throw error;
    await auditRepository.markIssueSynced(report.id, new Date().toISOString());
  }
}

async function pushDeletions(supabase: SupabaseClient): Promise<void> {
  const queue = await auditRepository.listSyncQueue();
  const deletedAuditIds = queue
    .filter((item) => item.entity === 'audits' && !isKnownSampleAuditId(item.entityId))
    .map((item) => item.entityId);
  for (const auditId of deletedAuditIds) {
    const local = await auditRepository.getAudit(auditId);
    if (local) continue;
    const { error } = await supabase.from('audits').delete().eq('id', auditId);
    if (error) throw error;
  }
}

export async function syncNow(): Promise<SyncSnapshot> {
  await auditRepository.purgeSampleSyncQueue();
  const supabase = getSupabaseClient();
  if (!supabase) {
    lastError = '';
    await emit();
    return currentSnapshot();
  }
  const identity = (await restoreAuthSession()) ?? readCachedIdentity();
  if (!identity) {
    lastError = '';
    await emit();
    return currentSnapshot();
  }
  if (!navigator.onLine) {
    lastError = '';
    await emit();
    return currentSnapshot();
  }

  syncing = true;
  lastError = '';
  await emit();
  try {
    const { error: centreError } = await supabase.from('centres').upsert(
      TWE_CENTRES.map((name) => ({ id: name, name })),
    );
    if (centreError) throw centreError;

    await pushDeletions(supabase);

    const audits = await auditRepository.listAudits();
    const sampleAuditIds = new Set(
      audits.filter((audit) => isSampleAudit(audit)).map((audit) => audit.id),
    );
    const realAudits = audits.filter((audit) => !isSampleAudit(audit));
    for (const audit of realAudits) {
      const bundle = await auditRepository.getBundle(audit.id);
      if (bundle) await pushBundle(supabase, bundle, identity);
    }
    await pushLogsAndIssues(supabase, sampleAuditIds);
    const queue = await auditRepository.listSyncQueue();
    await auditRepository.clearSyncQueue(queue.map((item) => item.id));
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
  } catch (error) {
    lastError = extractErrorMessage(error, 'Sync failed. Local audits are unchanged.');
  } finally {
    syncing = false;
    await emit();
  }
  return currentSnapshot();
}

export function startBackgroundSync(): void {
  void auditRepository.purgeSampleSyncQueue();
  if (!authReady) {
    authReady = restoreAuthSession().then(() => undefined);
  }
  const supabase = getSupabaseClient();
  if (supabase) {
    supabase.auth.onAuthStateChange(() => {
      void restoreAuthSession().then(() => emit());
    });
  }
  if (!isSupabaseConfigured()) return;
  const run = () => {
    void syncNow();
  };
  window.addEventListener('online', run);
  window.setTimeout(run, 1200);
}
