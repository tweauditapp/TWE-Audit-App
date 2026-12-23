import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { AuditNav } from '../components/AuditNav';
import {
  CHECKLIST_SECTIONS,
  ITEM_BY_NUMBER,
  PENALTIES,
  RISK_CONTROLS,
  SECTION_BY_ID,
  type Penalty,
  type RiskControl,
  type SectionId,
} from '../data/checklist';
import { QR_LINKED_ITEMS, qrSummaryForItem } from '../data/qr';
import { compressImage, photoFilename } from '../lib/images';
import { isoToDisplay, nowIso } from '../lib/dates';
import { getPriorAudit, priorSubstandardMap } from '../lib/history';
import { isFlagged, isItemAnswered, riskTone, scoreAudit } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditMeta, DocAttachment, DocumentationItem, ItemResponse, PhotoRecord, QrReview } from '../types';
import { responseId } from '../types';

type FilterMode = 'All' | 'Unanswered' | 'Flagged';

export function SectionChecklist() {
  const { auditId, sectionId } = useParams();
  const navigate = useNavigate();
  const section = SECTION_BY_ID[(sectionId ?? 'A') as SectionId];
  const [audit, setAudit] = useState<AuditMeta | null>(null);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [docs, setDocs] = useState<DocumentationItem[]>([]);
  const [attachments, setAttachments] = useState<DocAttachment[]>([]);
  const [qrReview, setQrReview] = useState<QrReview | null>(null);
  const [priorFlags, setPriorFlags] = useState<Map<number, ItemResponse>>(new Map());
  const [filter, setFilter] = useState<FilterMode>('All');
  const [savingItem, setSavingItem] = useState<number | null>(null);

  async function load() {
    if (!auditId) return;
    const bundle = await auditRepository.getBundle(auditId);
    if (!bundle) return;
    setAudit(bundle.audit);
    setResponses(Object.fromEntries(bundle.responses.map((response) => [response.itemNumber, response])));
    setPhotos(bundle.photos);
    setDocs(bundle.documentationItems);
    setAttachments(bundle.docAttachments);
    setQrReview(bundle.qrReview);
    setPriorFlags(priorSubstandardMap(await getPriorAudit(bundle.audit)));
  }

  useEffect(() => {
    void load();
  }, [auditId, sectionId]);

  const score = useMemo(() => {
    if (!audit) return null;
    return scoreAudit(audit, Object.values(responses), photos);
  }, [audit, responses, photos]);

  const sectionScore = score?.sections.find((entry) => entry.sectionId === section?.id);

  const visibleItems = useMemo(() => {
    if (!section) return [];
    return section.itemNumbers.filter((itemNumber) => {
      const response = responses[itemNumber];
      if (filter === 'Unanswered') return !isItemAnswered(response);
      if (filter === 'Flagged') return isFlagged(response);
      return true;
    });
  }, [section, responses, filter]);

  async function patchResponse(itemNumber: number, patch: Partial<ItemResponse>) {
    if (!auditId) return;
    const current = responses[itemNumber] ?? {
      id: responseId(auditId, itemNumber),
      auditId,
      itemNumber,
      riskControl: '' as const,
      penalty: '' as const,
      details: '',
      recommendation: '',
      updatedAt: nowIso(),
    };
    const next = { ...current, ...patch, updatedAt: nowIso() };
    setResponses((prev) => ({ ...prev, [itemNumber]: next }));
    setSavingItem(itemNumber);
    await auditRepository.saveResponse(next);
    if (audit) {
      await auditRepository.saveAudit({ ...audit, updatedAt: nowIso(), status: audit.status === 'Exported' ? 'Draft' : audit.status });
    }
    setSavingItem(null);
  }

  async function addPhotos(itemNumber: number, files: FileList | null) {
    if (!auditId || !files?.length) return;
    const existing = photos.filter((photo) => photo.itemNumber === itemNumber).length;
    const created: PhotoRecord[] = [];
    for (const [index, file] of Array.from(files).entries()) {
      const blob = await compressImage(file);
      const photo: PhotoRecord = {
        id: crypto.randomUUID(),
        auditId,
        itemNumber,
        filename: photoFilename(itemNumber, existing + index + 1, section.id),
        caption: '',
        mimeType: 'image/jpeg',
        blob,
        createdAt: nowIso(),
      };
      await auditRepository.savePhoto(photo);
      created.push(photo);
    }
    setPhotos((prev) => [...prev, ...created]);
  }

  async function updateCaption(photo: PhotoRecord, caption: string) {
    const next = { ...photo, caption };
    setPhotos((prev) => prev.map((entry) => (entry.id === photo.id ? next : entry)));
    await auditRepository.savePhoto(next);
  }

  async function removePhoto(photo: PhotoRecord) {
    await auditRepository.deletePhoto(photo.id);
    setPhotos((prev) => prev.filter((entry) => entry.id !== photo.id));
  }

  if (!section || !audit || !sectionScore) {
    return (
      <AppShell title="Section checklist" backTo={auditId ? `/audits/${auditId}` : '/'}>
        <p className="text-muted">Loading section...</p>
      </AppShell>
    );
  }

  const sectionIndex = CHECKLIST_SECTIONS.findIndex((entry) => entry.id === section.id);
  const previous = CHECKLIST_SECTIONS[sectionIndex - 1];
  const next = CHECKLIST_SECTIONS[sectionIndex + 1];

  return (
    <AppShell
      title={`${section.id}. ${section.name}`}
      subtitle={`${audit.centreName} · weight x${section.weight}`}
      backTo={`/audits/${audit.id}`}
      backLabel="Overview"
    >
      <AuditNav auditId={audit.id} current="" />
      <div className="safe-bottom grid gap-4">
        <div className="rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-line">
          <p className="font-semibold text-navy">Risk control key</p>
          <p className="mt-1 text-muted">
            L green, M yellow, H red. An R prefix (RL, RM, RH) is orange and means a repeat finding from the previous audit.
          </p>
        </div>

        {visibleItems.map((itemNumber) => {
          const item = ITEM_BY_NUMBER[itemNumber];
          const response = responses[itemNumber];
          const itemPhotos = photos.filter((photo) => photo.itemNumber === itemNumber);
          const prior = priorFlags.get(itemNumber);
          const itemDocs = docs.filter((entry) => entry.relatedItemNumbers.includes(itemNumber));
          const qrLinked = QR_LINKED_ITEMS.includes(itemNumber);
          return (
            <article
              key={itemNumber}
              className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ${prior ? 'ring-maroon' : 'ring-line'}`}
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">
                  {item.number}
                </span>
                <div>
                  <div className="flex flex-wrap gap-2">
                    {prior ? (
                      <span className="rounded-full bg-maroon px-2 py-0.5 text-xs font-semibold text-white">
                        Red Flag (Prior Audit)
                      </span>
                    ) : null}
                    {qrLinked ? (
                      <span className="rounded-full bg-teal px-2 py-0.5 text-xs font-semibold text-white">
                        Linked from QR
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-navy">{item.title}</h2>
                  {prior ? (
                    <p className="mt-2 rounded-lg bg-maroon/10 px-3 py-2 text-sm text-maroon">
                      Last audit: {prior.riskControl || 'No risk'} · {prior.penalty || 'No penalty'}.{' '}
                      {prior.details || 'No note recorded last time.'}
                    </p>
                  ) : null}
                  {qrLinked ? (
                    <p className="mt-2 rounded-lg bg-teal/10 px-3 py-2 text-sm text-teal-dark">
                      {qrSummaryForItem(qrReview, itemNumber) || 'Complete the Quality Review to feed this item.'}{' '}
                      Auditor notes can still be edited below.
                    </p>
                  ) : null}
                  {itemDocs.length ? (
                    <div className="mt-2 rounded-lg bg-slate-bg px-3 py-2 text-sm">
                      <p className="font-semibold text-navy">Documentation audit</p>
                      {itemDocs.map((doc) => {
                        const files = attachments.filter((entry) => entry.documentationItemId === doc.id);
                        return (
                          <p key={doc.id} className="mt-1 text-muted">
                            {doc.title}: last {doc.lastDate ? isoToDisplay(doc.lastDate) : 'not recorded'}, next due{' '}
                            {doc.nextDueDate ? isoToDisplay(doc.nextDueDate) : 'not recorded'}
                            {files.length ? ` · ${files.map((file) => file.filename).join(', ')}` : ''}
                            {doc.notes ? ` · ${doc.notes}` : ''}
                          </p>
                        );
                      })}
                    </div>
                  ) : null}
                  {item.subItems.length ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                      {item.subItems.map((sub) => (
                        <li key={sub}>{sub}</li>
                      ))}
                    </ul>
                  ) : null}
                  {item.notes.map((note) => (
                    <p key={note} className="mt-2 text-xs text-muted">
                      {note}
                    </p>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold">Effectiveness of risk control</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {RISK_CONTROLS.map((risk) => {
                    const selected = response?.riskControl === risk;
                    return (
                      <button
                        key={risk}
                        type="button"
                        title={risk.startsWith('R') ? 'Repeat finding' : `Risk control ${risk}`}
                        onClick={() => void patchResponse(itemNumber, { riskControl: risk as RiskControl })}
                        className={`min-h-12 rounded-xl text-sm font-bold ${
                          selected
                            ? riskTone(risk)
                            : prior && risk.startsWith('R')
                              ? 'border-2 border-risk-r bg-risk-r/10 text-risk-r'
                              : 'border border-line bg-slate-bg'
                        }`}
                      >
                        {risk}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold">Penalty</p>
                <div className="flex flex-wrap gap-2">
                  {PENALTIES.map((penalty) => {
                    const selected = response?.penalty === penalty;
                    return (
                      <button
                        key={penalty}
                        type="button"
                        onClick={() => void patchResponse(itemNumber, { penalty: penalty as Penalty })}
                        className={`min-h-11 rounded-xl px-3 text-sm font-semibold ${
                          selected ? 'bg-navy text-white' : 'border border-line bg-slate-bg'
                        }`}
                      >
                        {penalty}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="mt-4 grid gap-1 text-sm font-semibold">
                Details / findings
                <textarea
                  value={response?.details ?? ''}
                  onChange={(event) => void patchResponse(itemNumber, { details: event.target.value })}
                  rows={4}
                  placeholder={item.detailsHints[0] ?? 'Record what was observed on site.'}
                  className="rounded-xl border border-line px-3 py-2 font-normal"
                />
              </label>

              <div className="mt-4 grid gap-2">
                <p className="text-sm font-semibold">Recommendation</p>
                <div className="flex flex-wrap gap-2">
                  {item.recommendationPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void patchResponse(itemNumber, { recommendation: preset })}
                      className="rounded-xl border border-line bg-slate-bg px-3 py-2 text-left text-xs font-medium"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  value={response?.recommendation ?? ''}
                  onChange={(event) =>
                    void patchResponse(itemNumber, { recommendation: event.target.value })
                  }
                  rows={3}
                  className="rounded-xl border border-line px-3 py-2 text-sm"
                />
              </div>

              <div className="mt-4">
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl bg-teal px-4 text-sm font-semibold text-white">
                    Add photo
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      className="hidden"
                      onChange={(event) => {
                        void addPhotos(itemNumber, event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                  <label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-line px-4 text-sm font-semibold">
                    Gallery
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(event) => {
                        void addPhotos(itemNumber, event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <div className="mt-3 grid gap-3">
                  {itemPhotos.map((photo) => (
                    <PhotoThumb
                      key={photo.id}
                      photo={photo}
                      onCaption={(caption) => void updateCaption(photo, caption)}
                      onDelete={() => void removePhoto(photo)}
                    />
                  ))}
                </div>
              </div>
              {savingItem === itemNumber ? (
                <p className="mt-2 text-xs text-muted">Saved on this device</p>
              ) : null}
            </article>
          );
        })}
      </div>

      <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-2">
          <div className="flex items-center justify-between text-sm">
            <p className="font-semibold text-navy">
              Section score {sectionScore.weightedScore}/{sectionScore.maxScore}
            </p>
            <p className="text-muted">
              (10 - {sectionScore.deduction}) x {section.weight}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['All', 'Unanswered', 'Flagged'] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`min-h-11 rounded-lg text-sm font-semibold ${
                  filter === mode ? 'bg-navy text-white' : 'border border-line'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!previous}
              onClick={() => previous && navigate(`/audits/${audit.id}/sections/${previous.id}`)}
              className="min-h-11 rounded-lg border border-line text-sm font-semibold disabled:opacity-40"
            >
              Previous section
            </button>
            <button
              type="button"
              onClick={() =>
                next
                  ? navigate(`/audits/${audit.id}/sections/${next.id}`)
                  : navigate(`/audits/${audit.id}/review`)
              }
              className="min-h-11 rounded-lg bg-teal text-sm font-semibold text-white"
            >
              {next ? 'Next section' : 'Review and export'}
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function PhotoThumb({
  photo,
  onCaption,
  onDelete,
}: {
  photo: PhotoRecord;
  onCaption: (caption: string) => void;
  onDelete: () => void;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.blob]);

  return (
    <div className="grid gap-2 rounded-xl border border-line p-2 sm:grid-cols-[120px_1fr]">
      {url ? (
        <img src={url} alt={photo.caption || photo.filename} className="h-28 w-full rounded-lg object-cover" />
      ) : (
        <div className="h-28 rounded-lg bg-slate-bg" />
      )}
      <div className="grid gap-2">
        <p className="text-xs font-semibold text-muted">{photo.filename}</p>
        <input
          value={photo.caption}
          onChange={(event) => onCaption(event.target.value)}
          placeholder="Caption"
          className="min-h-11 rounded-lg border border-line px-3 text-sm"
        />
        <button
          type="button"
          onClick={onDelete}
          className="min-h-11 rounded-lg border border-maroon text-sm font-semibold text-maroon"
        >
          Delete photo
        </button>
      </div>
    </div>
  );
}
