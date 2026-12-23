import type { AuditBundle } from '../types';
import { scoreAudit } from './scoring';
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
