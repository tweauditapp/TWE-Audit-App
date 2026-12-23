import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { AuditNav } from '../components/AuditNav';
import { DOCUMENTATION_TEMPLATES } from '../data/documentation';
import { isoToDisplay, newId, nowIso } from '../lib/dates';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, DocAttachment, DocumentationCategory, DocumentationItem } from '../types';

const CATEGORIES: Array<{ id: DocumentationCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'calibration', label: 'Calibration and service' },
  { id: 'qualification', label: 'Qualifications and CPD' },
  { id: 'sop', label: 'SOP review' },
  { id: 'other', label: 'Other records' },
];

export function DocumentationAudit() {
  const { auditId } = useParams();
  const [bundle, setBundle] = useState<AuditBundle | null>(null);
  const [filter, setFilter] = useState<DocumentationCategory | 'all'>('all');

  async function load() {
    if (!auditId) return;
    setBundle(await auditRepository.getBundle(auditId));
  }

  useEffect(() => {
    void load();
  }, [auditId]);

  const items = useMemo(() => {
    if (!bundle) return [];
    return bundle.documentationItems.filter((item) => filter === 'all' || item.category === filter);
  }, [bundle, filter]);

  async function patchItem(item: DocumentationItem, patch: Partial<DocumentationItem>) {
    const next = { ...item, ...patch, updatedAt: nowIso() };
    await auditRepository.saveDocumentationItem(next);
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            documentationItems: prev.documentationItems.map((entry) => (entry.id === item.id ? next : entry)),
          }
        : prev,
    );
  }

  async function addFiles(item: DocumentationItem, files: FileList | null) {
    if (!auditId || !files?.length) return;
    const created: DocAttachment[] = [];
    for (const file of Array.from(files)) {
      const attachment: DocAttachment = {
        id: newId(),
        auditId,
        documentationItemId: item.id,
        filename: file.name,
        mimeType: file.type || 'application/octet-stream',
        blob: file,
        createdAt: nowIso(),
      };
      await auditRepository.saveDocAttachment(attachment);
      created.push(attachment);
    }
    setBundle((prev) => (prev ? { ...prev, docAttachments: [...prev.docAttachments, ...created] } : prev));
  }

  async function removeAttachment(attachment: DocAttachment) {
    await auditRepository.deleteDocAttachment(attachment.id);
    setBundle((prev) =>
      prev
        ? { ...prev, docAttachments: prev.docAttachments.filter((entry) => entry.id !== attachment.id) }
        : prev,
    );
  }

  if (!bundle) {
    return (
      <AppShell title="Documentation Audit" backTo="/">
        <p className="text-muted">Loading documentation records...</p>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Documentation Audit"
      subtitle={`${bundle.audit.centreName} · ${isoToDisplay(bundle.audit.auditDate)}`}
      backTo={`/audits/${bundle.audit.id}`}
      backLabel="Overview"
    >
      <AuditNav auditId={bundle.audit.id} current="/documentation" />
      <p className="mb-4 rounded-xl bg-white px-3 py-2 text-sm text-muted shadow-sm ring-1 ring-line">
        Capture pre-audit records here. Dates and attached documents also appear on the related site visit items in sections C, D and F.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        {CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setFilter(category.id)}
            className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${
              filter === category.id ? 'bg-navy text-white' : 'border border-line bg-white'
            }`}
          >
            {category.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3">
        {items.map((item) => {
          const attachments = bundle.docAttachments.filter((entry) => entry.documentationItemId === item.id);
          const template = DOCUMENTATION_TEMPLATES.find((entry) => item.id.endsWith(entry.key));
          return (
            <article key={item.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal">
                {item.category} · items {item.relatedItemNumbers.join(', ')}
              </p>
              <h2 className="mt-1 text-lg font-semibold text-navy">{item.title}</h2>
              {template ? (
                <p className="mt-1 text-sm text-muted">Linked to checklist item {template.relatedItemNumbers.join(', ')}.</p>
              ) : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-medium">
                  Last date (YYYY-MM-DD)
                  <input
                    type="date"
                    value={item.lastDate}
                    onChange={(event) => void patchItem(item, { lastDate: event.target.value })}
                    className="min-h-12 rounded-xl border border-line px-3 font-normal"
                  />
                </label>
                <label className="grid gap-1 text-sm font-medium">
                  Next due date (YYYY-MM-DD)
                  <input
                    type="date"
                    value={item.nextDueDate}
                    onChange={(event) => void patchItem(item, { nextDueDate: event.target.value })}
                    className="min-h-12 rounded-xl border border-line px-3 font-normal"
                  />
                </label>
              </div>
              <label className="mt-3 grid gap-1 text-sm font-medium">
                Notes
                <textarea
                  value={item.notes}
                  onChange={(event) => void patchItem(item, { notes: event.target.value })}
                  rows={2}
                  className="rounded-xl border border-line px-3 py-2 font-normal"
                />
              </label>
              <label className="mt-3 inline-flex min-h-12 cursor-pointer items-center rounded-xl bg-teal px-4 text-sm font-semibold text-white">
                Attach PDF or image
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    void addFiles(item, event.target.files);
                    event.target.value = '';
                  }}
                />
              </label>
              <div className="mt-3 grid gap-2">
                {attachments.map((attachment) => (
                  <div key={attachment.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-bg px-3 py-2 text-sm">
                    <span>{attachment.filename}</span>
                    <button
                      type="button"
                      onClick={() => void removeAttachment(attachment)}
                      className="font-semibold text-maroon"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}
