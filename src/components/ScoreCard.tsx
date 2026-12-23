import type { AuditScore } from '../lib/scoring';

export function ScoreCard({ score }: { score: AuditScore }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Overall score
          </p>
          <p className="mt-1 text-3xl font-bold text-navy">
            {score.overall}
            <span className="text-lg font-semibold text-muted"> / {score.max}</span>
          </p>
          <p className="text-lg font-semibold text-ink">{score.percent}%</p>
        </div>
        <div
          className={`rounded-xl px-3 py-2 text-sm font-semibold ${
            score.passed ? 'bg-risk-l text-white' : 'bg-risk-h text-white'
          }`}
        >
          {score.passed ? 'Meets 80% accreditation' : 'Below 80% accreditation'}
        </div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-bg px-3 py-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Follow-up cadence
          </p>
          <p className="mt-1 font-medium">{score.followUpLabel}</p>
        </div>
        <div className="rounded-xl bg-slate-bg px-3 py-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Checklist progress
          </p>
          <p className="mt-1 font-medium">
            {score.itemsCompleted} of {score.itemsTotal} items answered
          </p>
        </div>
      </div>
    </section>
  );
}
