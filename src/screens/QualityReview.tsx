import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { AuditNav } from '../components/AuditNav';
import {
  QR_CATEGORIES,
  QR_LINKED_ITEMS,
  qrCompliance,
  qrSummaryForItem,
  qrTotalScore,
  shouldReplaceDetailsWithQr,
} from '../data/qr';
import { isoToDisplay, nowIso } from '../lib/dates';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, ItemResponse, QrCategoryId, QrReview } from '../types';
import { responseId } from '../types';

export function QualityReview() {
  const { auditId } = useParams();
  const [bundle, setBundle] = useState<AuditBundle | null>(null);

  useEffect(() => {
    if (!auditId) return;
    void auditRepository.getBundle(auditId).then(setBundle);
  }, [auditId]);

  async function save(next: QrReview) {
    const stamped = { ...next, updatedAt: nowIso() };
    await auditRepository.saveQrReview(stamped);
    const responses = [...(bundle?.responses ?? [])];
    for (const itemNumber of QR_LINKED_ITEMS) {
      const summary = qrSummaryForItem(stamped, itemNumber);
      const current = responses.find((response) => response.itemNumber === itemNumber);
      if (current && !shouldReplaceDetailsWithQr(current.details)) continue;
      const nextResponse: ItemResponse = {
        id: current?.id ?? responseId(stamped.auditId, itemNumber),
        auditId: stamped.auditId,
        itemNumber,
        riskControl: current?.riskControl ?? '',
        penalty: current?.penalty ?? '',
        details: summary,
        recommendation: current?.recommendation ?? '',
        updatedAt: nowIso(),
      };
      await auditRepository.saveResponse(nextResponse);
      const index = responses.findIndex((response) => response.itemNumber === itemNumber);
      if (index >= 0) responses[index] = nextResponse;
      else responses.push(nextResponse);
    }
    setBundle((prev) => (prev ? { ...prev, qrReview: stamped, responses } : prev));
  }

  if (!bundle || !bundle.qrReview) {
    return (
      <AppShell title="Quality Review" backTo="/">
        <p className="text-muted">Loading quality review...</p>
      </AppShell>
    );
  }

  const review = bundle.qrReview;

  function patchCategory(id: QrCategoryId, patch: Partial<QrReview['categories'][QrCategoryId]>) {
    void save({
      ...review,
      categories: {
        ...review.categories,
        [id]: { ...review.categories[id], ...patch },
      },
    });
  }

  return (
    <AppShell
      title="Quality Review (QR)"
      subtitle={`${bundle.audit.centreName} · ${isoToDisplay(bundle.audit.auditDate)}`}
      backTo={`/audits/${bundle.audit.id}`}
      backLabel="Overview"
    >
      <AuditNav auditId={bundle.audit.id} current="/qr" />
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <label className="grid gap-1 text-sm font-medium">
          RFA date range
          <input
            value={review.dateRange}
            onChange={(event) => void save({ ...review, dateRange: event.target.value })}
            placeholder="DD/MM/YYYY to DD/MM/YYYY"
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>
        <p className="mt-3 text-sm text-muted">
          Compliance is calculated from 50 reviewed cases unless you change the number reviewed. Outcomes feed items 44, 47, 49 and 54.
        </p>
        <p className="mt-3 text-2xl font-bold text-navy">Total score {qrTotalScore(review)}%</p>
      </section>

      <div className="mt-4 grid gap-3">
        {QR_CATEGORIES.map((category) => {
          const result = review.categories[category.id];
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
                    value={result.casesReviewed}
                    onChange={(event) =>
                      patchCategory(category.id, { casesReviewed: Math.max(1, Number(event.target.value) || 50) })
                    }
                    className="min-h-12 rounded-xl border border-line px-3 font-normal"
                  />
                </label>
              </div>
              <label className="mt-3 grid gap-1 text-sm font-medium">
                General feedback
                <textarea
                  value={result.comments}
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
    </AppShell>
  );
}
