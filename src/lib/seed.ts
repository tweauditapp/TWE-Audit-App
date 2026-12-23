import {
  createAllDemoAuditBundles,
  SAMPLE_AUDIT_ID,
  SAMPLE_PRIOR_AUDIT_ID,
} from '../data/demo';
import { auditRepository } from '../storage/indexedDbRepository';

const SEEDED_KEY = 'twe-audit-seeded-v3';

async function writeSamples(): Promise<void> {
  const bundles = await createAllDemoAuditBundles();
  for (const bundle of bundles) {
    await auditRepository.replaceBundle(bundle);
  }
  localStorage.setItem(SEEDED_KEY, '1');
}

export async function ensureSampleAudit(): Promise<void> {
  const current = await auditRepository.getAudit(SAMPLE_AUDIT_ID);
  const prior = await auditRepository.getAudit(SAMPLE_PRIOR_AUDIT_ID);
  const seeded = localStorage.getItem(SEEDED_KEY) === '1';

  if (current && prior && seeded) return;

  if (!seeded) {
    await writeSamples();
    return;
  }

  if (!current && !prior) {
    const audits = await auditRepository.listAudits();
    if (audits.length === 0) await writeSamples();
    return;
  }

  if (!prior) {
    const bundles = await createAllDemoAuditBundles();
    const priorBundle = bundles.find((bundle) => bundle.audit.id === SAMPLE_PRIOR_AUDIT_ID);
    if (priorBundle) await auditRepository.replaceBundle(priorBundle);
  }
  if (!current) {
    const bundles = await createAllDemoAuditBundles();
    const currentBundle = bundles.find((bundle) => bundle.audit.id === SAMPLE_AUDIT_ID);
    if (currentBundle) await auditRepository.replaceBundle(currentBundle);
  }
}

export async function restoreSampleAudit(): Promise<string> {
  await writeSamples();
  return SAMPLE_AUDIT_ID;
}
