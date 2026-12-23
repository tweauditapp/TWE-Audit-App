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
  { key: 'site', n: 3, label: 'Site Audit (A-I)', to: '/sections/A' },
  { key: 'qr', n: 4, label: 'Quality Review', to: '/qr' },
  { key: 'exportReady', n: 5, label: 'Export & Finalise', to: '/review' },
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
    <nav aria-label="Audit steps" className="mb-4 overflow-x-auto">
      <ol className="flex min-w-max gap-2">
        {STEPS.map((step) => {
          const href = `/audits/${auditId}${step.to}`;
          const active = current === step.to || (step.key === 'site' && current.startsWith('/sections'));
          const done = completed[step.key];
          return (
            <li key={step.key}>
              <Link
                to={href}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${
                  active ? 'bg-navy text-white' : 'border border-line bg-white'
                }`}
              >
                <span>{step.n}.</span>
                <span>{step.label}</span>
                {done ? <span aria-label="Completed">✓</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
