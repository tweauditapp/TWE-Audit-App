import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { AuditStickyHeader } from '../components/AuditStickyHeader';
import { CHECKLIST_SECTIONS, ITEM_BY_NUMBER } from '../data/checklist';
import { isoToDisplay } from '../lib/dates';
import { scoreAudit } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, PhotoRecord } from '../types';

export function PhotoReport() {
  const { auditId } = useParams();
  const [bundle, setBundle] = useState<AuditBundle | null>(null);

  useEffect(() => {
    if (!auditId) return;
    void auditRepository.getBundle(auditId).then(setBundle);
  }, [auditId]);

  if (!bundle) {
    return (
      <AppShell title="Photo evidence" backTo="/">
        <p>Loading photos...</p>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Photo evidence report"
      subtitle={bundle.audit.centreName}
      backTo={`/audits/${bundle.audit.id}/review`}
      backLabel="Review"
      centreName={bundle.audit.centreName}
      actions={
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center rounded-lg bg-teal px-3 text-sm font-semibold"
        >
          Print / PDF
        </button>
      }
    >
      <div className="print:hidden">
        <AuditStickyHeader
          audit={bundle.audit}
          score={scoreAudit(bundle.audit, bundle.responses, bundle.photos)}
          backTo={`/audits/${bundle.audit.id}/review`}
        />
      </div>
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line print:shadow-none print:ring-0">
        <img src="/twe-logo.png" alt="The Work Expert" className="h-12 w-auto" />
        <h2 className="mt-3 text-2xl font-bold text-navy">Photo evidence pack</h2>
        <p className="mt-1 text-sm text-muted">
          {bundle.audit.centreName} · {isoToDisplay(bundle.audit.auditDate)} · Doc {bundle.audit.documentNumber}
        </p>
        {bundle.audit.isSample ? (
          <p className="mt-2 text-sm font-semibold text-maroon">Sample audit photos for demonstration.</p>
        ) : null}

        {bundle.photos.length === 0 ? (
          <p className="mt-6 text-muted">No photos have been added to this audit.</p>
        ) : (
          CHECKLIST_SECTIONS.map((section) => {
            const photos = bundle.photos.filter((photo) =>
              section.itemNumbers.includes(photo.itemNumber),
            );
            if (!photos.length) return null;
            return (
              <section key={section.id} className="mt-6">
                <h2 className="border-b border-line pb-2 text-lg font-semibold text-navy">
                  {section.id}. {section.name}
                </h2>
                <div className="mt-3 grid gap-4">
                  {photos.map((photo) => (
                    <PhotoBlock key={photo.id} photo={photo} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </AppShell>
  );
}

function PhotoBlock({ photo }: { photo: PhotoRecord }) {
  const [url, setUrl] = useState('');
  const item = ITEM_BY_NUMBER[photo.itemNumber];
  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.blob]);

  return (
    <figure className="break-inside-avoid rounded-xl border border-line p-3">
      <figcaption className="mb-2 text-sm font-semibold">
        Item {photo.itemNumber}: {item?.title}
      </figcaption>
      {url ? <img src={url} alt={photo.caption || photo.filename} className="max-h-[420px] w-full rounded-lg object-contain" /> : null}
      <p className="mt-2 text-sm text-muted">
        {photo.filename}
        {photo.caption ? ` · ${photo.caption}` : ''}
      </p>
    </figure>
  );
}
