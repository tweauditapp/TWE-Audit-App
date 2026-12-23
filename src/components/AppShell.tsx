import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useOnline } from '../hooks/useOnline';
import { SyncSettings } from './SyncSettings';

interface AppShellProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  title,
  subtitle,
  backTo,
  backLabel = 'Back',
  actions,
  children,
}: AppShellProps) {
  const online = useOnline();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-slate-bg text-ink">
      <header className="no-print sticky top-0 z-30 bg-navy text-white shadow-md">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link to="/" className="shrink-0 rounded bg-white px-2 py-1">
            <img
              src="/twe-logo.png"
              alt="The Work Expert"
              className="h-9 w-auto max-w-[148px] object-contain"
            />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-wide">{title}</p>
            {subtitle ? (
              <p className="truncate text-xs text-white/75">{subtitle}</p>
            ) : null}
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              online ? 'bg-teal text-white' : 'bg-maroon text-white'
            }`}
          >
            {online ? 'Online' : 'Offline'}
          </span>
        </div>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pb-3">
          <div className="flex flex-wrap gap-2">
            {backTo ? (
              <Link
                to={backTo}
                className="inline-flex min-h-11 items-center rounded-lg bg-white/10 px-3 text-sm font-medium"
              >
                {backLabel}
              </Link>
            ) : null}
            <Link
              to="/"
              className="inline-flex min-h-11 items-center rounded-lg bg-white/10 px-3 text-sm font-medium"
            >
              Audits
            </Link>
            <Link
              to="/follow-ups"
              className="inline-flex min-h-11 items-center rounded-lg bg-white/10 px-3 text-sm font-medium"
            >
              Follow-Ups & Reminders
            </Link>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex min-h-11 items-center rounded-lg bg-white/10 px-3 text-sm font-medium"
            >
              Settings / Sync
            </button>
          </div>
          <div className="flex flex-wrap justify-end gap-2">{actions}</div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4">{children}</main>
      <SyncSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
