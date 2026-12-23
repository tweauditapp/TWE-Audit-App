import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { TWE_CENTRES } from '../data/centres';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle } from '../types';

export type SyncStatusLabel = 'Local Only' | 'Synced' | 'Syncing' | 'Offline Queue';

export interface SyncSnapshot {
  configured: boolean;
  status: SyncStatusLabel;
  queued: number;
  lastSyncedAt: string | null;
  lastError: string;
}

const LAST_SYNC_KEY = 'twe-audit-last-sync';
const listeners = new Set<(snapshot: SyncSnapshot) => void>();

let client: SupabaseClient | null | undefined;
let syncing = false;
let lastError = '';

function envValue(name: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  const value = import.meta.env[name];
  return typeof value === 'string' ? value.trim() : '';
}

export function isSupabaseConfigured(): boolean {
  return Boolean(envValue('VITE_SUPABASE_URL') && envValue('VITE_SUPABASE_ANON_KEY'));
}

export function getSupabaseClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (!isSupabaseConfigured()) {
    client = null;
    return null;
  }
  try {
    client = createClient(envValue('VITE_SUPABASE_URL'), envValue('VITE_SUPABASE_ANON_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (error) {
    lastError = error instanceof Error ? error.message : 'Could not start the Supabase client.';
    client = null;
  }
  return client;
}

async function currentSnapshot(): Promise<SyncSnapshot> {
  const queued = (await auditRepository.listSyncQueue()).length;
  const configured = isSupabaseConfigured();
  let status: SyncStatusLabel = 'Local Only';
  if (configured && syncing) status = 'Syncing';
  else if (configured && queued > 0) status = 'Offline Queue';
  else if (configured) status = 'Synced';
  return {
    configured,
    status,
    queued,
    lastSyncedAt: localStorage.getItem(LAST_SYNC_KEY),
    lastError,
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
  };
}

async function pushBundle(supabase: SupabaseClient, bundle: AuditBundle): Promise<void> {
  const { error: auditError } = await supabase.from('audits').upsert(auditRow(bundle));
  if (auditError) throw auditError;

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
    const { error: uploadError } = await supabase.storage
      .from('audit-photos')
      .upload(path, photo.blob, { upsert: true, contentType: photo.mimeType });
    if (uploadError) throw uploadError;
    const { error } = await supabase.from('audit_photos').upsert({
      id: photo.id,
      audit_id: photo.auditId,
      item_number: photo.itemNumber,
      filename: photo.filename,
      caption: photo.caption,
      mime_type: photo.mimeType,
      storage_path: path,
      created_at: photo.createdAt,
    });
    if (error) throw error;
  }
}

export async function syncNow(): Promise<SyncSnapshot> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    lastError = '';
    await emit();
    return currentSnapshot();
  }
  if (!navigator.onLine) {
    lastError = 'This device is offline. Changes stay in the local queue.';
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

    const audits = await auditRepository.listAudits();
    for (const audit of audits) {
      const bundle = await auditRepository.getBundle(audit.id);
      if (bundle) await pushBundle(supabase, bundle);
    }
    const queue = await auditRepository.listSyncQueue();
    await auditRepository.clearSyncQueue(queue.map((item) => item.id));
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
  } catch (error) {
    lastError = error instanceof Error ? error.message : 'Sync failed. Local audits are unchanged.';
  } finally {
    syncing = false;
    await emit();
  }
  return currentSnapshot();
}

export function startBackgroundSync(): void {
  if (!isSupabaseConfigured()) return;
  const run = () => {
    void syncNow();
  };
  window.addEventListener('online', run);
  window.setTimeout(run, 1200);
}
