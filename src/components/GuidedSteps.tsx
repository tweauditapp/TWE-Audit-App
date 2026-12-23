import { Link } from 'react-router-dom';

export interface GuidedStepState {
  setup: boolean;
  docs: boolean;
  site: boolean;
  qr: boolean;
  exportReady: boolean;
}

const STEPS = [
  { key: 'setup', n: 1, label: 'Setup', to: '/setup' },
  { key: 'docs', n: 2, label: 'Docs', to: '/documentation' },
  { key: 'site', n: 3, label: 'Audit', to: '/sections/A' },
  { key: 'qr', n: 4, label: 'QR', to: '/qr' },
  { key: 'exportReady', n: 5, label: 'Review', to: '/review' },
] as const;

export function GuidedSteps({
  auditId,
  current,
  completed,
}: {
  auditId: string;
  current: string;
  completed: GuidedStepState;
}) {
  return (
    <nav aria-label="Audit steps" className="mb-4">
      <ol className="grid grid-cols-5 gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-line">
        {STEPS.map((step) => {
          const href = '/audits/' + auditId + step.to;
          const active = current === step.to || (step.key === 'site' && current.startsWith('/sections'));
          const done = completed[step.key];
          return (
            <li key={step.key} className="min-w-0">
              <Link
                to={href}
                aria-current={active ? 'step' : undefined}
                className={
                  'flex min-h-10 min-w-0 items-center justify-center gap-0.5 rounded-lg px-0.5 text-[11px] font-semibold sm:text-sm ' +
                  (active ? 'bg-navy text-white' : 'text-ink hover:bg-slate-bg')
                }
              >
                <span className="whitespace-nowrap">
                  {step.n} {step.label}
                </span>
                {done ? (
                  <span aria-label="Completed" className={active ? 'text-emerald-300' : 'text-risk-l'}>
                    ✓
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
