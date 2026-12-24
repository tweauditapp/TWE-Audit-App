import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { AuditStickyHeader } from '../components/AuditStickyHeader';
import { GuidedSteps } from '../components/GuidedSteps';
import { SopCue, StepFooter } from '../components/StepFlow';
import { LockBanner } from '../components/LockBanner';
import {
  QR_CATEGORIES,
  QR_LINKED_ITEMS,
  qrCompliance,
  qrSummaryForItem,
  qrTotalScore,
  shouldReplaceDetailsWithQr,
} from '../data/qr';
import { guidedStepState } from '../lib/auditProgress';
import { isoToDisplay, nowIso } from '../lib/dates';
import { scoreAudit } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, ItemResponse, QrCategoryId, QrReview } from '../types';
import { isAuditLocked, responseId } from '../types';

export function QualityReview() {
  const { auditId } = useParams();
  const [bundle, setBundle] = useState<AuditBundle | null>(null);
  const [draftCases, setDraftCases] = useState<Partial<Record<QrCategoryId, string>>>({});
  const [message, setMessage] = useState('');
  const reviewRef = useRef<QrReview | null>(null);
  const saveChain = useRef(Promise.resolve());

  useEffect(() => {
    if (!auditId) return;
    void auditRepository.getBundle(auditId).then((next) => {
      reviewRef.current = next?.qrReview ?? null;
      setBundle(next);
    });
  }, [auditId]);

  async function applyQrToChecklist(review: QrReview, force = false) {
    const responses = [...(await auditRepository.listResponses(review.auditId))];
    for (const itemNumber of QR_LINKED_ITEMS) {
      const summary = qrSummaryForItem(review, itemNumber);
      const current = responses.find((response) => response.itemNumber === itemNumber);
      if (!force && current && !shouldReplaceDetailsWithQr(current.details, current.detailsFromQr)) continue;
      const nextResponse: ItemResponse = {
        id: current?.id ?? responseId(review.auditId, itemNumber),
        auditId: review.auditId,
        itemNumber,
        riskControl: current?.riskControl ?? '',
        penalty: current?.penalty ?? '',
        details: summary,
        recommendation: current?.recommendation ?? '',
        updatedAt: nowIso(),
        detailsFromQr: true,
        updatedByUserId: current?.updatedByUserId ?? '',
        updatedByEmail: current?.updatedByEmail ?? '',
        updatedByName: current?.updatedByName ?? '',
      };
      await auditRepository.saveResponse(nextResponse);
      const index = responses.findIndex((response) => response.itemNumber === itemNumber);
      if (index >= 0) responses[index] = nextResponse;
      else responses.push(nextResponse);
    }
    return responses;
  }

  async function save(next: QrReview, force = false) {
    if (!bundle || isAuditLocked(bundle.audit)) return;
    const stamped = { ...next, updatedAt: nowIso() };
    reviewRef.current = stamped;
    await auditRepository.saveQrReview(stamped);
    const responses = await applyQrToChecklist(stamped, force);
    setBundle((prev) => (prev ? { ...prev, qrReview: stamped, responses } : prev));
  }

  function queueSave(next: QrReview, force = false) {
    reviewRef.current = next;
    setBundle((prev) => (prev ? { ...prev, qrReview: next } : prev));
    saveChain.current = saveChain.current.then(() => save(next, force)).catch(() => undefined);
    return saveChain.current;
  }

  if (!bundle || !bundle.qrReview) {
    return (
      <AppShell title="Quality Review" backTo="/">
        <p className="text-muted">Loading quality review...</p>
      </AppShell>
    );
  }

  const review = bundle.qrReview;
  const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
  const locked = isAuditLocked(bundle.audit);

  function patchCategory(id: QrCategoryId, patch: Partial<QrReview['categories'][QrCategoryId]>) {
    const current = reviewRef.current ?? review;
    void queueSave({
      ...current,
      categories: {
        ...current.categories,
        [id]: { ...current.categories[id], ...patch },
      },
    });
  }

  return (
    <AppShell
      title="Quality Review (QR)"
      subtitle={`${bundle.audit.centreName} · ${isoToDisplay(bundle.audit.auditDate)}`}
      backTo={`/audits/${bundle.audit.id}`}
      backLabel="Overview"
      centreName={bundle.audit.centreName}
    >
      <AuditStickyHeader audit={bundle.audit} score={score} backTo={`/audits/${bundle.audit.id}`} />
      <GuidedSteps auditId={bundle.audit.id} current="/qr" completed={guidedStepState(bundle)} />
      <LockBanner audit={bundle.audit} onUnlocked={() => window.location.reload()} />
      <SopCue step="qr" />
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <label className="grid gap-1 text-sm font-medium">
          RFA date range
          <input
            value={review.dateRange}
            disabled={locked}
            onChange={(event) => void queueSave({ ...(reviewRef.current ?? review), dateRange: event.target.value })}
            placeholder="DD/MM/YYYY to DD/MM/YYYY"
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>
        <p className="mt-3 text-sm text-muted">
          Compliance is calculated from 50 reviewed cases unless you change the number reviewed. Outcomes feed items 44, 47, 49 and 54.
        </p>
        <p className="mt-3 text-2xl font-bold text-navy">QR Compliance Score {qrTotalScore(review)}%</p>
        <p className="mt-1 text-sm text-muted">
          Starts at 100% (0 issues out of 50 cases). Enter any cases requiring attention below to update.
        </p>
        <button
          type="button"
          disabled={locked}
          onClick={() => {
            void queueSave(reviewRef.current ?? review, true).then(() =>
              setMessage('QR outcomes synced to items 44, 47, 49 and 54.'),
            );
          }}
          className="mt-3 min-h-12 rounded-xl bg-navy px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          Sync QR to checklist items
        </button>
        {message ? <p className="mt-2 text-sm font-medium text-teal-dark">{message}</p> : null}
      </section>

      <div className="mt-4 grid gap-3">
        {QR_CATEGORIES.map((category) => {
          const result = review.categories[category.id];
          const casesValue = draftCases[category.id] ?? String(result.casesReviewed);
          return (
            <article key={category.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-navy">{category.label}</h2>
                  <p className="text-sm text-muted">
                    Linked to item{category.linkedItems.length > 1 ? 's' : ''} {category.linkedItems.join(', ')}
                  </p>
                </div>
                <p className="text-lg font-bold text-teal">{qrCompliance(result)}%</p>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-medium">
                  Requiring attention (n)
                  <input
                    type="number"
                    min={0}
                    disabled={locked}
                    value={result.requiringAttention}
                    onChange={(event) =>
                      patchCategory(category.id, { requiringAttention: Math.max(0, Number(event.target.value) || 0) })
                    }
                    className="min-h-12 rounded-xl border border-line px-3 font-normal"
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Number of assessments reviewed
                  <input
                    type="number"
                    min={1}
                    disabled={locked}
                    value={casesValue}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setDraftCases((prev) => ({ ...prev, [category.id]: raw }));
                      if (raw === '') return;
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed >= 1) {
                        patchCategory(category.id, { casesReviewed: parsed });
                      }
                    }}
                    onBlur={() => {
                      const raw = draftCases[category.id];
                      const parsed = Number(raw);
                      const nextValue = raw === undefined || raw === '' || !Number.isFinite(parsed) || parsed < 1 ? 50 : parsed;
                      setDraftCases((prev) => {
                        const copy = { ...prev };
                        delete copy[category.id];
                        return copy;
                      });
                      if (nextValue !== result.casesReviewed) {
                        patchCategory(category.id, { casesReviewed: nextValue });
                      }
                    }}
                    className="min-h-12 rounded-xl border border-line px-3 font-normal"
                  />
                </label>
              </div>
              <label className="mt-3 grid gap-1 text-sm font-medium">
                General feedback
                <textarea
                  value={result.comments}
                  disabled={locked}
                  onChange={(event) => patchCategory(category.id, { comments: event.target.value })}
                  rows={3}
                  className="rounded-xl border border-line px-3 py-2 font-normal"
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                {category.linkedItems.map((itemNumber) => (
                  <Link
                    key={itemNumber}
                    to={`/audits/${bundle.audit.id}/sections/${itemNumber >= 51 ? 'F' : 'E'}`}
                    className="text-sm font-semibold text-teal"
                  >
                    Open item {itemNumber}
                  </Link>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      <StepFooter
        previous={{ to: `/audits/${bundle.audit.id}/sections/I`, label: 'Previous: Section I · Audit Administration' }}
        next={{ to: `/audits/${bundle.audit.id}/review`, label: 'Next: Step 5 · Review & Sign-Off' }}
      />
    </AppShell>
  );
}
