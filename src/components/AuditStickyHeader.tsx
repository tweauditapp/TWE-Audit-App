import { useLocation } from 'react-router-dom';
import { SyncStatusStrip } from './SyncStatusStrip';
import type { AuditScore } from '../lib/scoring';
import type { AuditMeta } from '../types';

function savedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return hh + ':' + mm;
}

export function stepFromPath(pathname: string): number | null {
  if (pathname.endsWith('/setup')) return 1;
  if (pathname.endsWith('/documentation')) return 2;
  if (pathname.includes('/sections/')) return 3;
  if (pathname.endsWith('/qr')) return 4;
  if (pathname.endsWith('/review') || pathname.endsWith('/photos')) return 5;
  return null;
}

export function AuditStickyHeader({
  audit,
  score,
}: {
  audit: AuditMeta;
  score: AuditScore;
  backTo?: string;
}) {
  const location = useLocation();
  const step = stepFromPath(location.pathname);
  const time = savedTime(audit.updatedAt);
  const percent = Math.max(0, Math.min(100, score.completionPercent));
  return (
    <section
      aria-label="Audit progress"
      className="sticky top-14 z-20 mb-3 rounded-xl bg-white/95 px-3 py-2.5 shadow-sm ring-1 ring-line backdrop-blur"
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-snug text-navy">{audit.centreName}</p>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal/10 px-2 py-0.5 text-[11px] font-semibold text-teal-dark"
          title="Saved on this device"
        >
          Saved ✓{time ? ' ' + time : ''}
        </span>
      </div>
      <div className="mt-2 flex min-w-0 items-center gap-2.5">
        <div
          className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-300/80 ring-1 ring-inset ring-slate-300"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={score.itemsTotal}
          aria-valuenow={score.itemsCompleted}
          aria-label="Checklist progress"
        >
          <div
            className="h-full rounded-full bg-teal transition-[width] duration-300"
            style={{ width: percent + '%', minWidth: percent > 0 ? '0.75rem' : 0 }}
          />
        </div>
        <span className="shrink-0 text-xs font-bold tabular-nums text-navy">{percent}%</span>
      </div>
      <SyncStatusStrip auditId={audit.id} isSample={audit.isSample} />
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center justify-between gap-x-2 text-xs">
        <p className="font-semibold text-navy">{step ? 'Step ' + step + ' of 5' : 'Overview'}</p>
        <p className="font-medium text-muted">
          {score.itemsCompleted} of {score.itemsTotal} items ({percent}%)
        </p>
      </div>
    </section>
  );
}
