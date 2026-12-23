import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, AuditMeta, ItemResponse } from '../types';
import { isPriorSubstandard, scoreAudit, type AuditScore } from './scoring';

export interface CentreAuditPoint {
  audit: AuditMeta;
  score: AuditScore;
}

export async function listCentreHistory(centreName: string): Promise<CentreAuditPoint[]> {
  const audits = (await auditRepository.listAudits())
    .filter((audit) => audit.centreName === centreName)
    .sort((a, b) => a.auditDate.localeCompare(b.auditDate));
  const points: CentreAuditPoint[] = [];
  for (const audit of audits) {
    const bundle = await auditRepository.getBundle(audit.id);
    if (!bundle) continue;
    points.push({
      audit: bundle.audit,
      score: scoreAudit(bundle.audit, bundle.responses, bundle.photos),
    });
  }
  return points;
}

export async function getPriorAudit(audit: AuditMeta): Promise<AuditBundle | null> {
  const audits = await auditRepository.listAudits();
  const prior = audits
    .filter(
      (entry) =>
        entry.centreName === audit.centreName &&
        entry.id !== audit.id &&
        entry.auditDate < audit.auditDate,
    )
    .sort((a, b) => b.auditDate.localeCompare(a.auditDate))[0];
  if (!prior) return null;
  return auditRepository.getBundle(prior.id);
}

export function priorSubstandardMap(prior: AuditBundle | null): Map<number, ItemResponse> {
  const map = new Map<number, ItemResponse>();
  if (!prior) return map;
  for (const response of prior.responses) {
    if (isPriorSubstandard(response)) map.set(response.itemNumber, response);
  }
  return map;
}
