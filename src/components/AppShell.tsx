import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useOnline } from '../hooks/useOnline';
import { readCachedIdentity } from '../lib/identity';
import { hapticLight } from '../utils/haptics';

const ReportIssueModal = lazy(() => import('./ReportIssueModal').then((m) => ({ default: m.ReportIssueModal })));
const SyncSettings = lazy(() => import('./SyncSettings').then((m) => ({ default: m.SyncSettings })));

interface AppShellProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  actions?: ReactNode;
  children: ReactNode;
  centreName?: string;
  itemNumber?: number | null;
}

function Icon({ path, className = 'h-5 w-5' }: { path: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9v11h13V9M10 20v-6h4v6',
  followUps: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  settings:
    'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  account: 'M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  signOut: 'M15 12H4m0 0 4-4m-4 4 4 4M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8',
  issue: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 18l-6-6 6-6',
};

export function AppShell({
  title,
  subtitle,
  backTo,
  backLabel = 'Back',
  actions,
  children,
  centreName,
  itemNumber,
}: AppShellProps) {
  const online = useOnline();
  const identity = readCachedIdentity();
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const isHome = location.pathname === '/';
  const onFollowUps = location.pathname.startsWith('/follow-ups');

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  async function handleSignOut() {
    if (!window.confirm('Sign out of TWE Audit on this device? Audits saved on this device stay here.')) return;
    try {
      const m = await import('../lib/supabaseSync');
      await m.signOut();
    } catch {
      // Fall through: clearing the cached identity below still signs the user out locally.
    }
    try {
      localStorage.removeItem('twe-audit-identity');
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event('twe-auth-changed'));
  }

  const desktopNav = (active: boolean) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      active ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
    }`;

  const drawerRow =
    'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium text-white hover:bg-white/10 active:bg-white/15';

  const statusDot = (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${online ? 'bg-emerald-400' : 'bg-amber-400'}`}
      aria-hidden="true"
    />
  );

  return (
    <div className="min-h-dvh bg-slate-bg text-ink">
      <header className="no-print sticky top-0 z-30 isolate border-b border-white/10 bg-navy/95 text-white shadow-sm backdrop-blur supports-[backdrop-filter]:bg-navy/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:px-4 md:h-16 md:gap-4">
          {backTo ? (
            <Link
              to={backTo}
              aria-label={backLabel}
              className="-ml-1 inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg text-white/85 hover:bg-white/10 md:hidden"
            >
              <Icon path={ICONS.back} className="h-6 w-6" />
            </Link>
          ) : null}

          <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg" aria-label="TWE Audit home">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#620f19] shadow-sm ring-1 ring-white/25 md:h-10 md:w-10">
              <img src="/icon-192.png" alt="" className="h-full w-full object-contain" />
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              {isHome ? (
                <h1 className="whitespace-nowrap text-[17px] font-semibold tracking-tight">TWE Audit</h1>
              ) : (
                <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  TWE Audit
                </span>
              )}
              {isHome ? null : (
                <h1 className="max-w-[42vw] truncate text-sm font-semibold sm:max-w-xs md:max-w-sm">{title}</h1>
              )}
            </span>
          </Link>

          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main">
            {backTo ? (
              <Link to={backTo} className={desktopNav(false)}>
                {backLabel === 'Back' ? '‹ Back' : `‹ ${backLabel}`}
              </Link>
            ) : null}
            <Link to="/" className={desktopNav(isHome)} aria-current={isHome ? 'page' : undefined}>
              Audits
            </Link>
            <Link
              to="/follow-ups"
              className={desktopNav(onFollowUps)}
              aria-current={onFollowUps ? 'page' : undefined}
            >
              Follow-Ups
            </Link>
            <button type="button" onClick={() => setSettingsOpen(true)} className={desktopNav(false)}>
              Settings / Sync
            </button>
            <button type="button" onClick={() => setIssueOpen(true)} className={desktopNav(false)}>
              Report an Issue
            </button>
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
            <span
              className="hidden items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/85 md:inline-flex"
              title={online ? 'Online' : 'Offline'}
            >
              {statusDot}
              {online ? 'Online' : 'Offline'}
            </span>
            {identity ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white md:inline-flex"
                title={'Signed in as ' + identity.email}
              >
                <Icon path={ICONS.account} className="h-4 w-4 shrink-0" />
                <span className="max-w-[140px] truncate">{identity.role === 'admin' ? 'Admin' : identity.name}</span>
                <span className="text-white/50">·</span>
                <span>Sign out</span>
              </button>
            ) : null}
            <span
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-2 text-[11px] font-medium text-white/85 md:hidden"
              title={online ? 'Online' : 'Offline'}
            >
              {statusDot}
              <span className="sr-only">{online ? 'Online' : 'Offline'}</span>
            </span>
            {actions ? (
              <div className="flex items-center gap-1.5 [&_a]:!min-h-9 [&_a]:!rounded-lg [&_a]:!px-3 [&_a]:text-sm [&_button]:!min-h-9 [&_button]:!rounded-lg [&_button]:!px-3">
                {actions}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setMenuOpen((open) => !open);
              }}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors md:hidden ${
                menuOpen ? 'bg-white text-navy' : 'bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              <Icon path={menuOpen ? ICONS.close : ICONS.menu} className="h-6 w-6" />
            </button>
          </div>
        </div>

        {menuOpen ? (
          <>
            <button
              type="button"
              aria-label="Close menu"
              tabIndex={-1}
              onClick={closeMenu}
              className="fixed inset-x-0 bottom-0 top-14 -z-10 cursor-default bg-black/40 md:hidden"
            />
            <div
              id="mobile-menu"
              className="absolute inset-x-0 top-full border-b border-white/10 bg-navy-deep shadow-xl md:hidden"
            >
              <nav className="mx-auto grid max-w-6xl gap-1 px-3 py-3" aria-label="Menu">
                <Link
                  to="/"
                  onClick={closeMenu}
                  className={drawerRow + (isHome ? ' bg-white/10' : '')}
                  aria-current={isHome ? 'page' : undefined}
                >
                  <Icon path={ICONS.home} className="h-5 w-5 text-white/70" />
                  Home / Audits
                </Link>
                <Link
                  to="/follow-ups"
                  onClick={closeMenu}
                  className={`${drawerRow} ${onFollowUps ? 'bg-white/10' : ''}`}
                  aria-current={onFollowUps ? 'page' : undefined}
                >
                  <Icon path={ICONS.followUps} className="h-5 w-5 text-white/70" />
                  Follow-Ups &amp; Reminders
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    setSettingsOpen(true);
                  }}
                  className={drawerRow}
                >
                  <Icon path={ICONS.settings} className="h-5 w-5 text-white/70" />
                  Settings / Sync
                </button>
                {identity ? (
                  <div className="mt-1 border-t border-white/10 pt-2">
                    <div className="flex min-w-0 items-center gap-3 px-3 py-1.5">
                      <Icon path={ICONS.account} className="h-5 w-5 shrink-0 text-white/70" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-[15px] font-medium text-white">{identity.name}</span>
                        <span className="truncate text-xs text-white/60">
                          {identity.email}
                          {identity.role === 'admin' ? ' · Admin' : ''}
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        void handleSignOut();
                      }}
                      className={drawerRow}
                    >
                      <Icon path={ICONS.signOut} className="h-5 w-5 text-white/70" />
                      Sign out
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    setIssueOpen(true);
                  }}
                  className={drawerRow}
                >
                  <Icon path={ICONS.issue} className="h-5 w-5 text-white/70" />
                  Report an Issue
                </button>
                <p className="mt-1 flex items-center gap-1.5 px-3 pt-1 text-xs text-white/55">
                  {statusDot}
                  {online ? 'Online' : 'Offline, changes saved on this device'}
                  {subtitle && !isHome ? ` · ${subtitle}` : ''}
                </p>
              </nav>
            </div>
          </>
        ) : null}
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4">{children}</main>
      <footer className="no-print mx-auto max-w-5xl px-4 pb-6 text-center text-xs text-muted">
        <button type="button" className="font-semibold text-teal" onClick={() => setIssueOpen(true)}>
          Report an Issue
        </button>
      </footer>
      <Suspense fallback={null}>
        {settingsOpen ? <SyncSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} /> : null}
        {issueOpen ? (
          <ReportIssueModal
            open={issueOpen}
            onClose={() => setIssueOpen(false)}
            centreName={centreName}
            itemNumber={itemNumber}
          />
        ) : null}
      </Suspense>
    </div>
  );
}
