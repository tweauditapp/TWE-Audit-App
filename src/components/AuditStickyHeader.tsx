import { Link } from 'react-router-dom';
import { exportAuditBackup } from '../lib/backup';
import { scoreHeadline, type AuditScore } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditMeta } from '../types';

function savedLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Saved on device';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `Saved on device ✓ ${hh}:${mm}`;
}

export function AuditStickyHeader({
  audit,
  score,
  backTo,
}: {
  audit: AuditMeta;
  score: AuditScore;
  backTo: string;
}) {
  return (
    <section className="sticky top-[7.5rem] z-20 mb-4 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-line">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold text-navy">{audit.centreName}</p>
          <p className="text-sm text-muted">Doc {audit.documentNumber || 'not set'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/" className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold">
            Home
          </Link>
          <Link to={backTo} className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold">
            Back
          </Link>
          <button
            type="button"
            className="min-h-11 rounded-lg bg-navy px-3 text-sm font-semibold text-white"
            onClick={() => {
              void auditRepository.getBundle(audit.id).then((bundle) => {
                if (bundle) void exportAuditBackup(bundle);
              });
            }}
          >
            Backup JSON
          </button>
        </div>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-bg">
        <div className="h-full rounded-full bg-teal" style={{ width: `${score.completionPercent}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-medium">
          {score.itemsCompleted} of {score.itemsTotal} reviewed
        </p>
        <p className="font-semibold text-navy">{scoreHeadline(score)}</p>
        <span className="rounded-full bg-teal/10 px-2 py-1 text-xs font-semibold text-teal-dark">
          {savedLabel(audit.updatedAt)}
        </span>
      </div>
    </section>
  );
}
