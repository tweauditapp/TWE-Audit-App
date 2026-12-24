import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { AuditBackupBadge } from '../components/AuditBackupBadge';
import { SaveSyncLockCard } from '../components/SaveSyncLockCard';
import { AuditStickyHeader } from '../components/AuditStickyHeader';
import { DateField } from '../components/DateField';
import { GuidedSteps } from '../components/GuidedSteps';
import { SopCue, StepFooter } from '../components/StepFlow';
import { LockBanner } from '../components/LockBanner';
import { ScoreCard } from '../components/ScoreCard';
import { SiteCheckInBadge } from '../components/SiteCheckInCard';
import { TrendCharts } from '../components/TrendCharts';
import { CHECKLIST_SECTIONS, ITEM_BY_NUMBER, type SectionId } from '../data/checklist';
import { guidedStepState } from '../lib/auditProgress';
import { exportAuditBackup } from '../lib/backup';
import { isoToDisplay, nowIso } from '../lib/dates';
import { recalculateFollowUpSchedule } from '../lib/followUp';
import { listCentreHistory, type CentreAuditPoint } from '../lib/history';
import { downloadBlob } from '../lib/images';
import { isFlagged, scoreAudit, type AuditScore } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle } from '../types';
import { isAuditLocked } from '../types';

export function ReviewExport() {
  const { auditId } = useParams();
  const [bundle, setBundle] = useState<AuditBundle | null>(null);
  const [history, setHistory] = useState<CentreAuditPoint[]>([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    if (!auditId) return;
    const next = await auditRepository.getBundle(auditId);
    setBundle(next);
    if (next) setHistory(await listCentreHistory(next.audit.centreName));
  }

  useEffect(() => {
    void load();
  }, [auditId]);

  const score: AuditScore | null = useMemo(() => {
    if (!bundle) return null;
    return scoreAudit(bundle.audit, bundle.responses, bundle.photos);
  }, [bundle]);

  async function overrideDeduction(sectionId: SectionId, value: string) {
    if (!bundle || isAuditLocked(bundle.audit)) return;
    const parsed = Number(value);
    const overrides = { ...bundle.audit.sectionDeductionOverrides };
    if (value === '' || Number.isNaN(parsed)) {
      delete overrides[sectionId];
    } else {
      overrides[sectionId] = Math.min(10, Math.max(0, parsed));
    }
    const audit = {
      ...bundle.audit,
      sectionDeductionOverrides: overrides,
      updatedAt: nowIso(),
    };
    await auditRepository.saveAudit(audit);
    if (bundle.followUp) {
      const nextScore = scoreAudit(audit, bundle.responses, bundle.photos);
      await auditRepository.saveFollowUp(recalculateFollowUpSchedule(bundle.followUp, nextScore.percent));
    }
    await load();
  }

  async function markStatus(status: AuditBundle['audit']['status']) {
    if (!bundle) return;
    if (isAuditLocked(bundle.audit) && (status === 'Completed' || status === 'Exported')) {
      setMessage('This audit is already locked.');
      return;
    }
    if (isAuditLocked(bundle.audit) && status !== 'Completed' && status !== 'Exported') {
      setMessage('Reopen the audit with a written reason before changing its status.');
      return;
    }
    const audit = { ...bundle.audit, status, updatedAt: nowIso() };
    await auditRepository.saveAudit(audit);
    await load();
  }

  async function onExportExcel() {
    if (!bundle) return;
    setBusy('excel');
    setMessage('');
    try {
      const { excelFilename, exportAuditExcel } = await import('../export/excelExport');
      const blob = await exportAuditExcel(bundle);
      downloadBlob(blob, excelFilename(bundle));
      if (!isAuditLocked(bundle.audit) && score && score.unanswered.length === 0) {
        await markStatus('Exported');
      }
      setMessage('Excel report downloaded. The file stays editable.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Excel export failed.');
    } finally {
      setBusy('');
    }
  }

  async function onExportWord() {
    if (!bundle) return;
    setBusy('word');
    setMessage('');
    try {
      const { exportWordSummary, wordFilename } = await import('../export/wordExport');
      const blob = await exportWordSummary(bundle);
      downloadBlob(blob, wordFilename(bundle));
      setMessage('Word executive summary downloaded. The file stays editable.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Word export failed.');
    } finally {
      setBusy('');
    }
  }

  async function saveSummaryFields(patch: Partial<AuditBundle['audit']>) {
    if (!bundle || isAuditLocked(bundle.audit)) return;
    const audit = { ...bundle.audit, ...patch, updatedAt: nowIso() };
    await auditRepository.saveAudit(audit);
    setBundle({ ...bundle, audit });
  }

  async function saveDueDate(iso: string) {
    if (!bundle?.followUp || !score || isAuditLocked(bundle.audit)) return;
    const followUp = recalculateFollowUpSchedule(
      { ...bundle.followUp, actionPlanDueDate: iso, updatedAt: nowIso() },
      score.scoreState === 'unscored' ? 79 : score.percent,
    );
    await auditRepository.saveFollowUp(followUp);
    setBundle({ ...bundle, followUp });
  }

  async function onExportZip() {
    if (!bundle) return;
    setBusy('zip');
    setMessage('');
    try {
      const { exportPhotoZip, photoZipFilename } = await import('../export/photoExport');
      const blob = await exportPhotoZip(bundle);
      downloadBlob(blob, photoZipFilename(bundle));
      setMessage('Photo evidence ZIP downloaded.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Photo ZIP export failed.');
    } finally {
      setBusy('');
    }
  }

  if (!bundle || !score) {
    return (
      <AppShell title="Review and export" backTo="/">
        <p className="text-muted">Loading review...</p>
      </AppShell>
    );
  }

  const locked = isAuditLocked(bundle.audit);
  const findings = bundle.responses
    .filter((response) => isFlagged(response))
    .sort((a, b) => a.itemNumber - b.itemNumber);

  return (
    <AppShell
      title="Review and export"
      subtitle={`${bundle.audit.centreName} · ${isoToDisplay(bundle.audit.auditDate)}`}
      backTo={`/audits/${bundle.audit.id}`}
      backLabel="Overview"
      centreName={bundle.audit.centreName}
    >
      <AuditStickyHeader audit={bundle.audit} score={score} backTo={`/audits/${bundle.audit.id}`} />
      <GuidedSteps auditId={bundle.audit.id} current="/review" completed={guidedStepState(bundle)} />
      <SopCue step="review" />
      <LockBanner audit={bundle.audit} onUnlocked={() => void load()} />
      <AuditBackupBadge auditId={bundle.audit.id} isSample={bundle.audit.isSample} />
      <ScoreCard score={score} />
      <SiteCheckInBadge checkIn={bundle.audit.siteCheckIn} />

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <h2 className="font-semibold text-navy">Executive summary details</h2>
        <div className="mt-3 grid gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Prepared for
            <input
              value={bundle.audit.preparedFor}
              disabled={locked}
              onChange={(event) => void saveSummaryFields({ preparedFor: event.target.value })}
              className="min-h-12 rounded-xl border border-line px-3 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            TWE sign-off names
            <input
              value={bundle.audit.signOffNames}
              disabled={locked}
              onChange={(event) => void saveSummaryFields({ signOffNames: event.target.value })}
              className="min-h-12 rounded-xl border border-line px-3 font-normal"
            />
          </label>
          <DateField
            label="Action plan due date"
            value={bundle.followUp?.actionPlanDueDate ?? ''}
            disabled={locked}
            onChange={(iso) => void saveDueDate(iso)}
          />
        </div>
      </section>

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <h2 className="font-semibold text-navy">Year-on-year trends</h2>
        <div className="mt-3">
          <TrendCharts history={history} />
        </div>
      </section>

      {score.unanswered.length ? (
        <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-maroon">
          <h2 className="font-semibold text-maroon">Unanswered items</h2>
          <p className="mt-1 text-sm text-muted">
            These items still need a risk control and a penalty before the audit is complete.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {score.unanswered.map((itemNumber) => {
              const item = ITEM_BY_NUMBER[itemNumber];
              return (
                <Link
                  key={itemNumber}
                  to={`/audits/${bundle.audit.id}/sections/${item.sectionId}`}
                  className="rounded-lg bg-maroon px-3 py-2 text-sm font-semibold text-white"
                >
                  Item {itemNumber}
                </Link>
              );
            })}
          </div>
        </section>
      ) : (
        <p className="mt-4 rounded-xl bg-risk-l/10 px-3 py-2 text-sm font-medium text-risk-l">
          All 68 items have a risk control and penalty.
        </p>
      )}

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <h2 className="font-semibold text-navy">Section deductions</h2>
        <p className="mt-1 text-sm text-muted">
          Deductions default to the sum of -1 and -2 penalties in the section, clamped from 0 to 10.
        </p>
        <div className="mt-3 grid gap-3">
          {CHECKLIST_SECTIONS.map((section) => {
            const sectionScore = score.sections.find((entry) => entry.sectionId === section.id)!;
            return (
              <div key={section.id} className="grid gap-2 rounded-xl bg-slate-bg p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="font-semibold">
                    {section.id}. {section.name}
                  </p>
                  <p className="text-sm text-muted">
                    Auto {sectionScore.autoDeduction} · score {sectionScore.weightedScore}/{sectionScore.maxScore}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  Override
                  <input
                    type="number"
                    min={0}
                    max={10}
                    disabled={locked}
                    value={bundle.audit.sectionDeductionOverrides[section.id] ?? ''}
                    placeholder={String(sectionScore.autoDeduction)}
                    onChange={(event) => void overrideDeduction(section.id, event.target.value)}
                    className="min-h-11 w-20 rounded-lg border border-line px-2"
                  />
                </label>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <h2 className="font-semibold text-navy">Findings</h2>
        <div className="mt-3 grid gap-3">
          {findings.length === 0 ? (
            <p className="text-sm text-muted">No flagged findings yet.</p>
          ) : (
            findings.map((finding) => {
              const item = ITEM_BY_NUMBER[finding.itemNumber];
              const photos = bundle.photos.filter((photo) => photo.itemNumber === finding.itemNumber);
              return (
                <article key={finding.id} className="rounded-xl border border-line p-3">
                  <p className="text-sm font-semibold text-navy">
                    Item {finding.itemNumber}: {item.title}
                  </p>
                  <p className="mt-1 text-sm">
                    {finding.riskControl || 'No risk'} · {finding.penalty || 'No penalty'} · {photos.length} photo
                    {photos.length === 1 ? '' : 's'}
                  </p>
                  <p className="mt-2 text-sm text-muted">{finding.details || 'No details recorded.'}</p>
                  <Link
                    to={`/audits/${bundle.audit.id}/sections/${item.sectionId}`}
                    className="mt-2 inline-flex text-sm font-semibold text-teal"
                  >
                    Open item
                  </Link>
                </article>
              );
            })
          )}
        </div>
      </section>

      <SaveSyncLockCard audit={bundle.audit} />

      <section className="mt-4 grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <h2 className="font-semibold text-navy">Export and finalise</h2>
        <button
          type="button"
          disabled={busy !== ''}
          onClick={() => void onExportExcel()}
          className="min-h-12 rounded-xl bg-navy text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === 'excel' ? 'Preparing Excel...' : 'Export editable Excel (.xlsx)'}
        </button>
        <button
          type="button"
          disabled={busy !== ''}
          onClick={() => void onExportWord()}
          className="min-h-12 rounded-xl bg-maroon text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === 'word' ? 'Preparing Word summary...' : 'Export Word Summary (.docx)'}
        </button>
        <Link
          to={`/audits/${bundle.audit.id}/photos`}
          className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line text-sm font-semibold"
        >
          Open photo evidence report
        </Link>
        <button
          type="button"
          disabled={busy !== ''}
          onClick={() => void onExportZip()}
          className="min-h-12 rounded-xl bg-teal text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === 'zip' ? 'Preparing ZIP...' : 'Download photo evidence ZIP'}
        </button>
        <button
          type="button"
          disabled={locked}
          onClick={() => void markStatus(score.unanswered.length ? 'In Progress' : 'Completed')}
          className="min-h-12 rounded-xl border border-line text-sm font-semibold disabled:opacity-50"
        >
          Mark as {score.unanswered.length ? 'In Progress' : 'Completed / Finalised'}
        </button>
        <button
          type="button"
          onClick={() => void exportAuditBackup(bundle)}
          className="min-h-12 rounded-xl border border-line text-sm font-semibold"
        >
          Download backup (JSON)
        </button>
        {message ? <p className="text-sm font-medium text-teal-dark">{message}</p> : null}
      </section>
      <StepFooter previous={{ to: `/audits/${bundle.audit.id}/qr`, label: 'Previous: Step 4 · QR Cases' }} />
    </AppShell>
  );
}
