import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DiscardAuditButton } from '../components/DiscardAuditButton';
import { AuditStickyHeader } from '../components/AuditStickyHeader';
import { GuidedSteps } from '../components/GuidedSteps';
import { SopCue, StepFooter } from '../components/StepFlow';
import { LockBanner } from '../components/LockBanner';
import { PriorRedFlags } from '../components/PriorRedFlags';
import { ScoreCard } from '../components/ScoreCard';
import { SiteCheckInBadge } from '../components/SiteCheckInCard';
import { TrendCharts } from '../components/TrendCharts';
import { CHECKLIST_SECTIONS } from '../data/checklist';
import { guidedStepState } from '../lib/auditProgress';
import { isoToDisplay } from '../lib/dates';
import { getPriorAudit, listCentreHistory, priorSubstandardMap, type CentreAuditPoint } from '../lib/history';
import { scoreAudit, type AuditScore } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, ItemResponse } from '../types';

export function AuditOverview() {
  const { auditId } = useParams();
  const navigate = useNavigate();
  const [bundle, setBundle] = useState<AuditBundle | null>(null);
  const [score, setScore] = useState<AuditScore | null>(null);
  const [history, setHistory] = useState<CentreAuditPoint[]>([]);
  const [priorFlags, setPriorFlags] = useState<Map<number, ItemResponse>>(new Map());

  async function load() {
    if (!auditId) return;
    const next = await auditRepository.getBundle(auditId);
    if (!next) return;
    setBundle(next);
    setScore(scoreAudit(next.audit, next.responses, next.photos));
    setHistory(await listCentreHistory(next.audit.centreName));
    setPriorFlags(priorSubstandardMap(await getPriorAudit(next.audit)));
  }

  useEffect(() => {
    void load();
  }, [auditId]);

  if (!bundle || !score) {
    return (
      <AppShell title="Audit overview" backTo="/">
        <p className="text-muted">Loading audit...</p>
      </AppShell>
    );
  }

  const audit = bundle.audit;

  return (
    <AppShell
      title={audit.centreName}
      subtitle={`${isoToDisplay(audit.auditDate)} · ${audit.auditType}${audit.isSample ? ' · Sample' : ''}`}
      backTo="/"
      backLabel="Home"
      centreName={audit.centreName}
    >
      <AuditStickyHeader audit={audit} score={score} backTo="/" />
      <GuidedSteps auditId={audit.id} current="" completed={guidedStepState(bundle)} />
      <LockBanner audit={audit} onUnlocked={() => void load()} />
      <SopCue step="overview" />
      {audit.isSample ? (
        <p className="mb-3 rounded-xl bg-maroon/10 px-3 py-2 text-sm font-medium text-maroon">
          Sample audit based on a completed Klerksdorp report. Use it to test every screen and export.
        </p>
      ) : null}
      <ScoreCard score={score} />
      <SiteCheckInBadge checkIn={audit.siteCheckIn} />

      <PriorRedFlags auditId={audit.id} priorFlags={priorFlags} />

      <section className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <h2 className="font-semibold text-navy">Year-on-year trends</h2>
        <p className="mt-1 text-sm text-muted">
          Charts use every audit on record for this centre, including archived and prior-year audits.
        </p>
        <div className="mt-3">
          <TrendCharts history={history} />
        </div>
      </section>

      <div className="mt-4 grid gap-3">
        {CHECKLIST_SECTIONS.map((section) => {
          const sectionScore = score.sections.find((entry) => entry.sectionId === section.id)!;
          const sectionFlags = section.itemNumbers.filter((itemNumber) => priorFlags.has(itemNumber)).length;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => navigate(`/audits/${audit.id}/sections/${section.id}`)}
              className="rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-line"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-teal">
                    Section {section.id} · weight x{section.weight}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-navy">{section.name}</h2>
                </div>
                <p className="text-lg font-bold text-navy">
                  {sectionScore.itemsCompleted === 0
                    ? 'Not yet scored'
                    : `${sectionScore.weightedScore}/${sectionScore.maxScore}`}
                </p>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div className="rounded-lg bg-slate-bg px-2 py-2">
                  <p className="text-xs text-muted">Items</p>
                  <p className="font-semibold">
                    {sectionScore.itemsCompleted}/{sectionScore.itemsTotal}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-bg px-2 py-2">
                  <p className="text-xs text-muted">Flagged</p>
                  <p className="font-semibold">{sectionScore.flaggedCount}</p>
                </div>
                <div className="rounded-lg bg-slate-bg px-2 py-2">
                  <p className="text-xs text-muted">Photos</p>
                  <p className="font-semibold">{sectionScore.photoCount}</p>
                </div>
              </div>
              {sectionFlags ? (
                <p className="mt-2 text-sm font-semibold text-maroon">
                  {sectionFlags} Red Flag (Prior Audit) item{sectionFlags === 1 ? '' : 's'}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>
      <StepFooter next={{ to: `/audits/${audit.id}/setup`, label: 'Start: Step 1 · Setup' }} />
      <DiscardAuditButton audit={audit} label="Discard this audit" variant="block" />
    </AppShell>
  );
}
