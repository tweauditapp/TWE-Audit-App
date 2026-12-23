import type { AuditBundle } from '../types';
import { scoreAudit } from './scoring';
import { CHECKLIST_SECTIONS } from '../data/checklist';
import type { GuidedStepState } from '../components/GuidedSteps';

export function guidedStepState(bundle: AuditBundle): GuidedStepState {
  const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
  const docsDone = bundle.documentationItems.some((item) => item.lastDate || item.nextDueDate || item.notes);
  const qrDone = Boolean(
    bundle.qrReview &&
      Object.values(bundle.qrReview.categories).some(
        (category) => category.requiringAttention > 0 || category.comments.trim(),
      ),
  );
  return {
    setup: Boolean(bundle.audit.centreName && bundle.audit.auditDate && bundle.audit.documentNumber),
    docs: docsDone,
    site: score.itemsCompleted === score.itemsTotal,
    qr: qrDone,
    exportReady: bundle.audit.status === 'Completed' || bundle.audit.status === 'Exported',
  };
}

/** Where "Continue" should drop the auditor: the first step that still needs work. */
export function resumePath(bundle: AuditBundle): string {
  const base = '/audits/' + bundle.audit.id;
  const state = guidedStepState(bundle);
  if (!state.setup) return base + '/setup';
  if (!state.docs) return base + '/documentation';
  if (!state.site) {
    const answered = new Set(
      bundle.responses.filter((r) => r.riskControl && r.penalty).map((r) => r.itemNumber),
    );
    for (const section of CHECKLIST_SECTIONS) {
      const open = section.itemNumbers.find((n) => !answered.has(n));
      if (open) return base + '/sections/' + section.id + '#item-' + open;
    }
    return base + '/sections/A';
  }
  if (!state.qr) return base + '/qr';
  return base + '/review';
}
