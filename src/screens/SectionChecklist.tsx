import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { CameraIcon, UploadIcon } from '../components/Icons';
import { AuditStickyHeader } from '../components/AuditStickyHeader';
import { GuidedSteps } from '../components/GuidedSteps';
import { sectionFlow, SopCue, StepFooter } from '../components/StepFlow';
import { LockBanner } from '../components/LockBanner';
import {
  CHECKLIST_ITEMS,

  ITEM_BY_NUMBER,
  PENALTIES,
  RISK_CONTROLS,
  SECTION_BY_ID,
  type Penalty,
  type RiskControl,
  type SectionId,
} from '../data/checklist';
import { QR_LINKED_ITEMS, qrSummaryForItem } from '../data/qr';
import { guidedStepState } from '../lib/auditProgress';
import { compressImage, photoFilename } from '../lib/images';
import { isoToDisplay, nowIso } from '../lib/dates';
import { getPriorAudit, priorSubstandardMap } from '../lib/history';
import { nextPhotoSequence, photoSaveErrorMessage } from '../lib/photos';
import { isFlagged, isItemAnswered, penaltyTone, riskTone, scoreAudit } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, AuditMeta, DocAttachment, DocumentationItem, ItemResponse, PhotoRecord, QrReview } from '../types';
import { isAuditLocked, responseId } from '../types';

type FilterMode = 'All' | 'Unanswered' | 'Flagged';

const RISK_SHORT_LABELS: Record<RiskControl, string> = {
  L: 'Low',
  M: 'Med',
  H: 'High',
  RL: 'Repeat L',
  RM: 'Repeat M',
  RH: 'Repeat H',
};

export function SectionChecklist() {
  const { auditId, sectionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const section = SECTION_BY_ID[(sectionId ?? 'A') as SectionId];
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [bundle, setBundle] = useState<AuditBundle | null>(null);
  const [audit, setAudit] = useState<AuditMeta | null>(null);
  const [responses, setResponses] = useState<Record<number, ItemResponse>>({});
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [docs, setDocs] = useState<DocumentationItem[]>([]);
  const [attachments, setAttachments] = useState<DocAttachment[]>([]);
  const [qrReview, setQrReview] = useState<QrReview | null>(null);
  const [priorFlags, setPriorFlags] = useState<Map<number, ItemResponse>>(new Map());
  const [filter, setFilter] = useState<FilterMode>('All');
  const [savingItem, setSavingItem] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [activeItem, setActiveItem] = useState<number | null>(null);
  const [expandedItem, setExpandedItem] = useState<number | null>(null);
  const [expansionReady, setExpansionReady] = useState(false);

  async function load() {
    if (!auditId) return;
    const next = await auditRepository.getBundle(auditId);
    if (!next) return;
    setBundle(next);
    setAudit(next.audit);
    setResponses(Object.fromEntries(next.responses.map((response) => [response.itemNumber, response])));
    setPhotos(next.photos);
    setDocs(next.documentationItems);
    setAttachments(next.docAttachments);
    setQrReview(next.qrReview);
    setPriorFlags(priorSubstandardMap(await getPriorAudit(next.audit)));
  }

  useEffect(() => {
    void load();
  }, [auditId, sectionId]);

  useEffect(() => {
    const match = /^#item-(\d+)$/.exec(location.hash);
    if (!match || !audit) return;
    const timer = window.setTimeout(() => {
      document
        .getElementById('item-' + match[1])
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [location.hash, sectionId, audit]);

  useEffect(() => {
    setExpansionReady(false);
    setExpandedItem(null);
  }, [sectionId, auditId]);

  useEffect(() => {
    if (!audit || !section || expansionReady) return;
    const match = /^#item-(\d+)$/.exec(location.hash);
    const hashItem = match ? Number(match[1]) : null;
    if (hashItem && section.itemNumbers.includes(hashItem)) {
      setExpandedItem(hashItem);
    } else {
      const firstOpen = section.itemNumbers.find((n) => !isItemAnswered(responses[n]));
      setExpandedItem(firstOpen ?? section.itemNumbers[0] ?? null);
    }
    setExpansionReady(true);
  }, [audit, section, responses, expansionReady, location.hash]);

  function openItem(itemNumber: number) {
    setExpandedItem(itemNumber);
    window.setTimeout(() => {
      document.getElementById('item-' + itemNumber)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function goToNextItem(itemNumber: number) {
    if (!section || !audit) return;
    const index = section.itemNumbers.indexOf(itemNumber);
    const nextInSection = section.itemNumbers[index + 1];
    if (nextInSection) {
      openItem(nextInSection);
      return;
    }
    const flow = sectionFlow(audit.id, section.id);
    navigate(flow.next.to);
  }

  const score = useMemo(() => {
    if (!audit) return null;
    return scoreAudit(audit, Object.values(responses), photos);
  }, [audit, responses, photos]);

  const sectionScore = score?.sections.find((entry) => entry.sectionId === section?.id);
  const locked = Boolean(audit && isAuditLocked(audit));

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
    if (!auditId || locked) return;
    setActiveItem(itemNumber);
    const current = responses[itemNumber] ?? {
      id: responseId(auditId, itemNumber),
      auditId,
      itemNumber,
      riskControl: '' as const,
      penalty: '' as const,
      details: '',
      recommendation: '',
      updatedAt: nowIso(),
      detailsFromQr: false,
      updatedByUserId: '',
      updatedByEmail: '',
      updatedByName: '',
    };
    const next = {
      ...current,
      ...patch,
      detailsFromQr: patch.details !== undefined ? false : current.detailsFromQr,
      updatedAt: nowIso(),
    };
    setResponses((prev) => ({ ...prev, [itemNumber]: next }));
    setSavingItem(itemNumber);
    try {
      await auditRepository.saveResponse(next);
      const refreshed = await auditRepository.getAudit(auditId);
      if (refreshed) setAudit(refreshed);
    } finally {
      setSavingItem(null);
    }
  }

  async function addPhotos(itemNumber: number, files: FileList | null) {
    if (!auditId || !files?.length || locked || !section) return;
    setPhotoError('');
    const created: PhotoRecord[] = [];
    let sequence = nextPhotoSequence(photos, itemNumber);
    try {
      for (const file of Array.from(files)) {
        const blob = await compressImage(file);
        const photo: PhotoRecord = {
          id: crypto.randomUUID(),
          auditId,
          itemNumber,
          filename: photoFilename(itemNumber, sequence, section.id),
          caption: '',
          mimeType: blob.type || file.type || 'image/jpeg',
          blob,
          createdAt: nowIso(),
          createdByUserId: '',
          createdByEmail: '',
          createdByName: '',
          syncedAt: '',
        };
        await auditRepository.savePhoto(photo);
        created.push(photo);
        sequence += 1;
      }
      setPhotos((prev) => [...prev, ...created]);
      const refreshed = await auditRepository.getAudit(auditId);
      if (refreshed) setAudit(refreshed);
    } catch (error) {
      setPhotoError(photoSaveErrorMessage(error));
    }
  }

  async function updateCaption(photo: PhotoRecord, caption: string) {
    if (locked) return;
    const next = { ...photo, caption };
    setPhotos((prev) => prev.map((entry) => (entry.id === photo.id ? next : entry)));
    await auditRepository.savePhoto(next);
  }

  async function removePhoto(photo: PhotoRecord) {
    if (locked) return;
    await auditRepository.deletePhoto(photo.id);
    setPhotos((prev) => prev.filter((entry) => entry.id !== photo.id));
  }

  function jumpToNextUnanswered() {
    const unanswered = CHECKLIST_ITEMS.find((item) => !isItemAnswered(responses[item.number]));
    if (!unanswered || !audit) return;
    navigate(`/audits/${audit.id}/sections/${unanswered.sectionId}`);
    window.setTimeout(() => {
      document.getElementById(`item-${unanswered.number}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  if (!section || !audit || !sectionScore || !bundle || !score) {
    return (
      <AppShell title="Section checklist" backTo={auditId ? `/audits/${auditId}` : '/'}>
        <p className="text-muted">Loading section...</p>
      </AppShell>
    );
  }


  return (
    <AppShell
      title={`${section.id}. ${section.name}`}
      subtitle={`${audit.centreName} · weight x${section.weight}`}
      backTo={`/audits/${audit.id}`}
      backLabel="Overview"
      centreName={audit.centreName}
      itemNumber={activeItem}
    >
      <AuditStickyHeader audit={audit} score={score} backTo={`/audits/${audit.id}`} />
      <GuidedSteps auditId={audit.id} current={`/sections/${section.id}`} completed={guidedStepState(bundle)} />
      <LockBanner audit={audit} onUnlocked={() => void load()} />
      <SopCue step="site" />
      <div className="grid gap-4">
        <div className="rounded-2xl bg-white p-3 text-sm shadow-sm ring-1 ring-line">
          <button
            type="button"
            aria-expanded={cheatSheetOpen}
            onClick={() => setCheatSheetOpen((open) => !open)}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg bg-slate-bg px-3 text-left font-semibold text-navy"
          >
            <span>? Scoring &amp; Rating Cheat Sheet</span>
            <span aria-hidden="true" className="text-xs">{cheatSheetOpen ? 'Hide ▲' : 'Show ▼'}</span>
          </button>
          {cheatSheetOpen ? (
            <div className="mt-3 grid gap-3 text-sm">
              <div>
                <p className="font-semibold text-navy">Effectiveness of risk control</p>
                <ul className="mt-1 grid gap-1 text-muted">
                  <li><span className="font-bold text-ink">L</span> = Low risk: no or minor control weaknesses (compliant).</li>
                  <li><span className="font-bold text-ink">M</span> = Medium risk: some control weaknesses, needs attention within 2 to 3 months.</li>
                  <li><span className="font-bold text-ink">H</span> = High risk: serious control weaknesses, needs urgent attention.</li>
                  <li><span className="font-bold text-ink">RL / RM / RH</span> = Repeat finding from the previous audit (same Low, Medium or High level).</li>
                </ul>
                <p className="mt-1 text-muted">Risk control sets the colour and flags repeat findings. It does not deduct points on its own.</p>
              </div>
              <div>
                <p className="font-semibold text-navy">Penalty</p>
                <ul className="mt-1 grid gap-1 text-muted">
                  <li><span className="font-bold text-ink">N/A, To Note, Important note, Reminder for next audit, Action required, Urgent attention required</span>: records the finding in the report. 0 points deducted.</li>
                  <li><span className="font-bold text-ink">-1</span>: deducts 1 point from the section score (out of 10).</li>
                  <li><span className="font-bold text-ink">-2</span>: deducts 2 points from the section score (out of 10).</li>
                </ul>
              </div>
              <div>
                <p className="font-semibold text-navy">Overall score</p>
                <p className="mt-1 text-muted">
                  Each section starts at 10, minus its -1 and -2 deductions, multiplied by its weight (A x1, B x1, C x1, D x2, E x4, F x2, G x1, H x1, I x1). Maximum 140. Pass mark is 80%.
                </p>
                <p className="mt-1 text-muted">
                  Follow-up: below 80% every 2 months, 80% to 89% every 3 months, 90% and above the standard annual cycle.
                </p>
              </div>
            </div>
          ) : null}
          <button
            type="button"
            onClick={jumpToNextUnanswered}
            className="mt-3 min-h-11 rounded-lg bg-navy px-3 text-sm font-semibold text-white"
          >
            Next Unanswered
          </button>
        </div>
        {photoError ? <p className="rounded-xl bg-maroon/10 px-3 py-2 text-sm font-medium text-maroon">{photoError}</p> : null}

        {visibleItems.map((itemNumber) => {
          const item = ITEM_BY_NUMBER[itemNumber];
          const response = responses[itemNumber];
          const answered = isItemAnswered(response);
          const itemPhotos = photos.filter((photo) => photo.itemNumber === itemNumber);
          const prior = priorFlags.get(itemNumber);
          const itemDocs = docs.filter((entry) => entry.relatedItemNumbers.includes(itemNumber));
          const qrLinked = QR_LINKED_ITEMS.includes(itemNumber);
          if (expandedItem !== itemNumber) {
            const statusText = answered
              ? (response?.riskControl ?? '') + ' · ' + (response?.penalty ?? '')
              : response?.riskControl || response?.penalty
                ? 'Partly scored'
                : 'Not reviewed';
            const statusClass = !answered
              ? 'bg-slate-bg text-muted ring-1 ring-line'
              : isFlagged(response)
                ? 'bg-risk-h text-white'
                : 'bg-risk-l text-white';
            return (
              <button
                type="button"
                id={`item-${itemNumber}`}
                key={itemNumber}
                style={{ scrollMarginTop: '13rem' }}
                onClick={() => openItem(itemNumber)}
                aria-expanded={false}
                className={
                  'flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl bg-white px-3 py-2 text-left shadow-sm ring-1 ' +
                  (prior ? 'ring-maroon/50' : 'ring-line')
                }
              >
                <span
                  className={
                    'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ' +
                    (answered ? 'bg-risk-l text-white' : 'bg-navy text-white')
                  }
                >
                  {answered ? '✓' : item.number}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-snug text-navy">
                    {answered ? item.number + '. ' : ''}
                    {item.title}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className={'rounded-full px-2 py-0.5 text-[11px] font-semibold ' + statusClass}>{statusText}</span>
                    {itemPhotos.length ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal/10 px-2 py-0.5 text-[11px] font-semibold text-teal-dark">
                        <CameraIcon className="h-3.5 w-3.5" /> {itemPhotos.length}
                      </span>
                    ) : null}
                    {prior ? (
                      <span className="rounded-full bg-maroon px-2 py-0.5 text-[11px] font-semibold text-white">Red flag</span>
                    ) : null}
                  </span>
                </span>
                <span aria-hidden="true" className="shrink-0 text-lg text-muted">›</span>
              </button>
            );
          }
          return (
            <article
              id={`item-${itemNumber}`}
              key={itemNumber}
              style={{ scrollMarginTop: '13rem' }}
              className={`min-w-0 overflow-hidden rounded-2xl bg-white p-3.5 shadow-sm ring-1 sm:p-4 ${
                answered ? 'border-l-4 border-l-risk-l ring-line' : 'bg-slate-bg/40 ring-line'
              } ${prior ? 'ring-maroon' : ''}`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">
                  {answered ? '✓' : item.number}
                </span>
                <div className="min-w-0 flex-1">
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
                    {itemPhotos.length ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal/10 px-2 py-0.5 text-xs font-semibold text-teal-dark">
                        <CameraIcon className="h-3.5 w-3.5" /> {itemPhotos.length}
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
                        disabled={locked}
                        title={risk.startsWith('R') ? 'Repeat finding' : `Risk control ${risk}`}
                        onClick={() => void patchResponse(itemNumber, { riskControl: risk as RiskControl })}
                        className={`min-h-12 rounded-xl text-sm font-bold ${
                          selected
                            ? riskTone(risk)
                            : prior && risk.startsWith('R')
                              ? 'border-2 border-risk-r bg-risk-r/10 text-risk-r'
                              : 'border border-line bg-white'
                        }`}
                      >
                        <span className="flex flex-col items-center leading-tight">
                          <span>{risk}</span>
                          <span className="text-[10px] font-semibold opacity-90">{RISK_SHORT_LABELS[risk]}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold">Penalty</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PENALTIES.map((penalty) => {
                    const selected = response?.penalty === penalty;
                    return (
                      <button
                        key={penalty}
                        type="button"
                        disabled={locked}
                        onClick={() => void patchResponse(itemNumber, { penalty: penalty as Penalty })}
                        className={`min-h-11 min-w-0 whitespace-normal break-words rounded-xl px-2 py-2 text-xs font-semibold leading-snug sm:px-3 sm:text-sm ${penaltyTone(penalty, selected)}`}
                      >
                        {penalty}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-dashed border-teal/40 bg-teal/5 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-navy">Photo evidence</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-teal-dark ring-1 ring-teal/30">
                    <CameraIcon className="h-3.5 w-3.5" /> {itemPhotos.length}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className={`inline-flex min-h-12 items-center min-w-0 justify-center rounded-xl bg-teal px-3 text-sm font-semibold text-white ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                    <CameraIcon className="mr-1.5 h-4 w-4" />
                    Take Photo
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                                            disabled={locked}
                      className="hidden"
                      onChange={(event) => {
                        void addPhotos(itemNumber, event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                  <label className={`inline-flex min-h-12 items-center min-w-0 justify-center rounded-xl border border-line bg-white px-3 text-sm font-semibold ${locked ? 'opacity-50' : 'cursor-pointer'}`}>
                    <UploadIcon className="mr-1.5 h-4 w-4" />
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={locked}
                      className="hidden"
                      onChange={(event) => {
                        void addPhotos(itemNumber, event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <div className={itemPhotos.length ? 'mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3' : 'hidden'}>
                  {itemPhotos.map((photo) => (
                    <PhotoThumb
                      key={photo.id}
                      photo={photo}
                      locked={locked}
                      onCaption={(caption) => void updateCaption(photo, caption)}
                      onDelete={() => void removePhoto(photo)}
                    />
                  ))}
                </div>
              </div>
              <label className="mt-4 grid gap-1 text-sm font-semibold">
                Comment / Finding
                <textarea
                  value={response?.details ?? ''}
                  disabled={locked}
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
                      disabled={locked}
                      onClick={() => void patchResponse(itemNumber, { recommendation: preset })}
                      className="max-w-full whitespace-normal break-words rounded-xl border border-line bg-slate-bg px-3 py-2 text-left text-xs font-medium"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  value={response?.recommendation ?? ''}
                  disabled={locked}
                  onChange={(event) =>
                    void patchResponse(itemNumber, { recommendation: event.target.value })
                  }
                  rows={3}
                  className="rounded-xl border border-line px-3 py-2 text-sm"
                />
              </div>

              {savingItem === itemNumber ? (
                <p className="mt-2 text-xs text-muted">Saved on this device</p>
              ) : null}
              {!answered && (response?.riskControl || response?.penalty) ? (
                <p className="mt-2 text-xs font-medium text-risk-r">
                  {!response?.riskControl ? 'Choose a risk control rating' : 'Choose a penalty'} to complete this item.
                </p>
              ) : null}
              <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedItem(null)}
                  className="min-h-12 rounded-xl border border-line px-4 text-sm font-semibold text-navy"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => goToNextItem(itemNumber)}
                  className="min-h-12 rounded-xl bg-navy px-4 text-sm font-semibold text-white"
                >
                  Next item →
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <StepFooter previous={sectionFlow(audit.id, section.id).previous} next={sectionFlow(audit.id, section.id).next} />

      <div className="no-print mt-4 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-line">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm">
            <p className="font-semibold text-navy">
              {sectionScore.itemsCompleted === 0
                ? 'Section not yet scored'
                : `Section score ${sectionScore.weightedScore}/${sectionScore.maxScore}`}
            </p>
            <p className="text-muted">
              {sectionScore.itemsCompleted}/{sectionScore.itemsTotal} reviewed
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
        </div>
      </div>
    </AppShell>
  );
}

function PhotoThumb({
  photo,
  locked,
  onCaption,
  onDelete,
}: {
  photo: PhotoRecord;
  locked: boolean;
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
    <div className="grid min-w-0 gap-1.5 rounded-xl border border-line bg-white p-1.5">
      {url ? (
        <img src={url} alt={photo.caption || photo.filename} className="h-28 w-full rounded-lg object-cover" />
      ) : (
        <div className="h-28 rounded-lg bg-slate-bg" />
      )}
      <input
        value={photo.caption}
        disabled={locked}
        onChange={(event) => onCaption(event.target.value)}
        placeholder="Caption"
        aria-label={'Caption for ' + photo.filename}
        className="min-h-10 w-full min-w-0 rounded-lg border border-line px-2 text-sm"
      />
      <button
        type="button"
        disabled={locked}
        onClick={onDelete}
        className="min-h-9 rounded-lg border border-maroon/40 text-xs font-semibold text-maroon disabled:opacity-50"
      >
        Remove
      </button>
    </div>
  );
}
