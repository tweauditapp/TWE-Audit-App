import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ensureSampleAudit } from './lib/seed';
import { readCachedIdentity } from './lib/identity';
import { SignInScreen } from './screens/SignInScreen';
import { AuditsHome } from './screens/AuditsHome';

const FollowUps = lazy(() => import('./screens/FollowUps').then((m) => ({ default: m.FollowUps })));
const AuditSetup = lazy(() => import('./screens/AuditSetup').then((m) => ({ default: m.AuditSetup })));
const AuditOverview = lazy(() => import('./screens/AuditOverview').then((m) => ({ default: m.AuditOverview })));
const SectionChecklist = lazy(() =>
  import('./screens/SectionChecklist').then((m) => ({ default: m.SectionChecklist })),
);
const DocumentationAudit = lazy(() =>
  import('./screens/DocumentationAudit').then((m) => ({ default: m.DocumentationAudit })),
);
const QualityReview = lazy(() => import('./screens/QualityReview').then((m) => ({ default: m.QualityReview })));
const ReviewExport = lazy(() => import('./screens/ReviewExport').then((m) => ({ default: m.ReviewExport })));
const PhotoReport = lazy(() => import('./screens/PhotoReport').then((m) => ({ default: m.PhotoReport })));

function RouteFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-bg text-sm text-muted" role="status">
      Loading...
    </div>
  );
}

export default function App() {
  const unsyncedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const cloudConfigured = Boolean(
    String(import.meta.env.VITE_SUPABASE_URL ?? '').trim() && String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim(),
  );
  const [signedIn, setSignedIn] = useState(() => Boolean(readCachedIdentity()));
  const [authChecked, setAuthChecked] = useState(!cloudConfigured);

  useEffect(() => {
    if (!cloudConfigured) return;
    let cancelled = false;
    void import('./lib/supabaseSync')
      .then(async (m) => {
        // Keeps a cached auditor signed in while offline; clears only if the server says the session is gone.
        await m.restoreAuthSession();
      })
      .catch(() => undefined)
      .finally(() => {
        if (cancelled) return;
        setSignedIn(Boolean(readCachedIdentity()));
        setAuthChecked(true);
      });
    const refresh = () => setSignedIn(Boolean(readCachedIdentity()));
    window.addEventListener('twe-auth-changed', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('twe-auth-changed', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [cloudConfigured]);

  useEffect(() => {
    // Warn before closing or reloading while changes are still waiting to back up.
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!unsyncedRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const checkPending = () => {
      void import('./storage/indexedDbRepository')
        .then((m) => m.getPendingSyncInfo())
        .then((info) => {
          unsyncedRef.current = info.count > 0;
        })
        .catch(() => undefined);
    };
    checkPending();
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('twe-sync-queue-changed', checkPending);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('twe-sync-queue-changed', checkPending);
    };
  }, []);

  useEffect(() => {
    void ensureSampleAudit()
      .then(() => {
        setReady(true);
        // Start cloud sync after the first paint so it never delays opening the app.
        const start = () =>
          void import('./lib/supabaseSync')
            .then((m) => m.startBackgroundSync())
            .catch(() => undefined);
        if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 3000 });
        else setTimeout(start, 1200);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not open local audit storage.');
        setReady(true);
      });
  }, []);

  if (!ready || !authChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-bg text-navy">
        Opening audits stored on this device...
      </div>
    );
  }

  if (cloudConfigured && !signedIn) {
    return <SignInScreen onSignedIn={() => setSignedIn(Boolean(readCachedIdentity()))} />;
  }

  return (
    <>
      {error ? (
        <p className="bg-maroon px-4 py-2 text-center text-sm text-white">{error}</p>
      ) : null}
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<AuditsHome />} />
          <Route path="/follow-ups" element={<FollowUps />} />
          <Route path="/audits/new" element={<AuditSetup />} />
          <Route path="/audits/:auditId/setup" element={<AuditSetup />} />
          <Route path="/audits/:auditId" element={<AuditOverview />} />
          <Route path="/audits/:auditId/sections/:sectionId" element={<SectionChecklist />} />
          <Route path="/audits/:auditId/documentation" element={<DocumentationAudit />} />
          <Route path="/audits/:auditId/qr" element={<QualityReview />} />
          <Route path="/audits/:auditId/review" element={<ReviewExport />} />
          <Route path="/audits/:auditId/photos" element={<PhotoReport />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
