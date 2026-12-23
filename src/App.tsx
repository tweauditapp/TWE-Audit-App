import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ensureSampleAudit } from './lib/seed';
import { startBackgroundSync } from './lib/supabaseSync';
import { AuditOverview } from './screens/AuditOverview';
import { AuditSetup } from './screens/AuditSetup';
import { AuditsHome } from './screens/AuditsHome';
import { DocumentationAudit } from './screens/DocumentationAudit';
import { FollowUps } from './screens/FollowUps';
import { PhotoReport } from './screens/PhotoReport';
import { QualityReview } from './screens/QualityReview';
import { ReviewExport } from './screens/ReviewExport';
import { SectionChecklist } from './screens/SectionChecklist';

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void ensureSampleAudit()
      .then(() => {
        startBackgroundSync();
        setReady(true);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Could not open local audit storage.');
        setReady(true);
      });
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-bg text-navy">
        Opening audits stored on this device...
      </div>
    );
  }

  return (
    <>
      {error ? (
        <p className="bg-maroon px-4 py-2 text-center text-sm text-white">{error}</p>
      ) : null}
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
    </>
  );
}
