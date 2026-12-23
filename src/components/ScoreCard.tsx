import { accreditationLabel, scoreHeadline, type AuditScore } from '../lib/scoring';

export function ScoreCard({ score }: { score: AuditScore }) {
  const badgeClass =
    score.scoreState === 'unscored'
      ? 'bg-slate-bg text-navy'
      : score.scoreState === 'provisional'
        ? 'bg-risk-m text-ink'
        : score.passed
          ? 'bg-risk-l text-white'
          : 'bg-risk-h text-white';

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Compliance score
          </p>
          <p className="mt-1 text-2xl font-bold text-navy sm:text-3xl">{scoreHeadline(score)}</p>
        </div>
        {score.scoreState !== 'unscored' ? (
          <div className={`rounded-xl px-3 py-2 text-sm font-semibold ${badgeClass}`}>
            {accreditationLabel(score)}
          </div>
        ) : null}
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
            Completion
          </p>
          <p className="mt-1 font-medium">
            {score.itemsCompleted}/{score.itemsTotal} reviewed · {score.completionPercent}%
          </p>
        </div>
      </div>
    </section>
  );
}
