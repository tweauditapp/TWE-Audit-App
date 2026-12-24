import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DiscardAuditButton } from '../components/DiscardAuditButton';
import { AuditStickyHeader } from '../components/AuditStickyHeader';
import { DateField } from '../components/DateField';
import { GuidedSteps } from '../components/GuidedSteps';
import { SopCue, StepFooter } from '../components/StepFlow';
import { LockBanner } from '../components/LockBanner';
import { SiteCheckInCard } from '../components/SiteCheckInCard';
import { guidedStepState } from '../lib/auditProgress';
import { scoreAudit } from '../lib/scoring';
import { TWE_CENTRES } from '../data/centres';
import { newId, nowIso, todayIsoDate, yearOf } from '../lib/dates';
import { formatCheckInLogDetail } from '../lib/geolocation';
import {
  duplicateDocumentNumber,
  isValidDocumentNumber,
  suggestDocumentNumber,
} from '../lib/documentNumber';
import { currentActor, readCachedIdentity } from '../lib/identity';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditBundle, AuditMeta, AuditType, SiteCheckIn } from '../types';
import { isAuditLocked } from '../types';

const AUDIT_TYPES: AuditType[] = ['Annual', 'Out-of-Cycle', 'Follow-Up'];

export function AuditSetup() {
  const { auditId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isNew = !auditId || auditId === 'new';
  const [bundle, setBundle] = useState<AuditBundle | null>(null);
  const [centreName, setCentreName] = useState('');
  const [customCentre, setCustomCentre] = useState(false);
  const [auditDate, setAuditDate] = useState(todayIsoDate());
  const [documentNumber, setDocumentNumber] = useState('');
  const [documentTouched, setDocumentTouched] = useState(false);
  const [auditorName, setAuditorName] = useState(() => {
    const identity = readCachedIdentity();
    return identity ? identity.name || identity.email : '';
  });
  const [personnelPresent, setPersonnelPresent] = useState('');
  const [preparedFor, setPreparedFor] = useState('');
  const [auditType, setAuditType] = useState<AuditType>('Annual');
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [existing, setExisting] = useState<AuditMeta | null>(null);
  const [siteCheckIn, setSiteCheckIn] = useState<SiteCheckIn | null>(null);
  const [audits, setAudits] = useState<AuditMeta[]>([]);

  useEffect(() => {
    void auditRepository.listAudits().then(setAudits);
    if (isNew) {
      const actor = currentActor();
      if (actor.name && actor.name !== 'Local auditor') setAuditorName(actor.name);
      const preset = searchParams.get('centre')?.trim() ?? '';
      if (preset) {
        setCentreName(preset);
        setCustomCentre(!TWE_CENTRES.includes(preset as (typeof TWE_CENTRES)[number]));
      }
      return;
    }
    void auditRepository.getBundle(auditId!).then((next) => {
      const audit = next?.audit ?? null;
      if (!audit || !next) {
        setError('This audit could not be found on this device.');
        return;
      }
      setBundle(next);
      setExisting(audit);
      setCentreName(audit.centreName);
      setCustomCentre(!TWE_CENTRES.includes(audit.centreName as (typeof TWE_CENTRES)[number]));
      setAuditDate(audit.auditDate);
      setDocumentNumber(audit.documentNumber);
      setDocumentTouched(true);
      setAuditorName(audit.auditorName);
      setPersonnelPresent(audit.personnelPresent);
      setPreparedFor(audit.preparedFor);
      setAuditType(audit.auditType);
      setSiteCheckIn(audit.siteCheckIn ?? null);
    });
  }, [auditId, isNew, searchParams]);

  useEffect(() => {
    if (!isNew || documentTouched) return;
    setDocumentNumber(suggestDocumentNumber(audits, yearOf(auditDate) || String(new Date().getFullYear())));
  }, [audits, auditDate, documentTouched, isNew]);

  useEffect(() => {
    const duplicate = duplicateDocumentNumber(audits, documentNumber, existing?.id);
    if (duplicate) {
      setWarning(`Document number ${documentNumber} is already used by ${duplicate.centreName}. You can still save if this is a deliberate override.`);
    } else if (documentNumber && !isValidDocumentNumber(documentNumber)) {
      setWarning('Use the NN/YYYY format, for example 02/2026.');
    } else {
      setWarning('');
    }
  }, [audits, documentNumber, existing?.id]);

  async function handleSiteCheckIn(nextCheckIn: SiteCheckIn) {
    setSiteCheckIn(nextCheckIn);
    if (!existing || isAuditLocked(existing)) return;
    const updated: AuditMeta = {
      ...existing,
      siteCheckIn: nextCheckIn,
      updatedAt: nowIso(),
    };
    await auditRepository.saveAudit(updated);
    setExisting(updated);
    if (bundle) setBundle({ ...bundle, audit: updated });
    const actor = currentActor();
    await auditRepository.appendAuditLog({
      id: newId(),
      auditId: updated.id,
      action: 'site_checkin',
      detail: formatCheckInLogDetail(nextCheckIn),
      reason: nextCheckIn.reason,
      createdAt: nowIso(),
      userId: actor.userId,
      email: actor.email,
      name: actor.name,
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (existing && isAuditLocked(existing)) {
      setError('This audit is locked. Reopen it before changing setup details.');
      return;
    }
    if (!centreName.trim()) {
      setError('Enter the RFA Centre name.');
      return;
    }
    if (!auditDate) {
      setError('Choose the audit date.');
      return;
    }
    if (!isValidDocumentNumber(documentNumber) && !window.confirm('The document number is not in NN/YYYY format. Save it anyway?')) {
      return;
    }
    const stamp = nowIso();
    const actor = currentActor();
    const audit: AuditMeta = {
      id: existing?.id ?? crypto.randomUUID(),
      centreName: centreName.trim(),
      auditDate,
      documentNumber: documentNumber.trim(),
      auditorName: auditorName.trim(),
      personnelPresent: personnelPresent.trim(),
      preparedFor: preparedFor.trim(),
      auditType,
      status: existing?.status ?? 'Draft',
      isSample: existing?.isSample ?? false,
      createdAt: existing?.createdAt ?? stamp,
      updatedAt: stamp,
      sectionDeductionOverrides: existing?.sectionDeductionOverrides ?? {},
      signOffNames: existing?.signOffNames ?? 'Tamryn Idsardi, Daleen Schoombee',
      isArchived: existing?.isArchived ?? false,
      lockedAt: existing?.lockedAt ?? '',
      lockedBy: existing?.lockedBy ?? '',
      createdByUserId: existing?.createdByUserId ?? actor.userId,
      updatedByUserId: actor.userId,
      createdByEmail: existing?.createdByEmail ?? actor.email,
      updatedByEmail: actor.email,
      createdByName: existing?.createdByName ?? actor.name,
      updatedByName: actor.name,
      siteCheckIn,
    };
    await auditRepository.saveAudit(audit);
    if (!existing && siteCheckIn) {
      await auditRepository.appendAuditLog({
        id: newId(),
        auditId: audit.id,
        action: 'site_checkin',
        detail: formatCheckInLogDetail(siteCheckIn),
        reason: siteCheckIn.reason,
        createdAt: nowIso(),
        userId: actor.userId,
        email: actor.email,
        name: actor.name,
      });
    }
    navigate(`/audits/${audit.id}/documentation`);
  }

  const locked = Boolean(existing && isAuditLocked(existing));

  return (
    <AppShell
      title={isNew ? 'New audit' : 'Audit setup'}
      subtitle="Centre details for the Excel report header"
      backTo={isNew ? '/' : `/audits/${auditId}`}
      centreName={centreName}
    >
      {existing && bundle ? (
        <>
          <AuditStickyHeader
            audit={existing}
            score={scoreAudit(bundle.audit, bundle.responses, bundle.photos)}
            backTo={`/audits/${existing.id}`}
          />
          <GuidedSteps auditId={existing.id} current="/setup" completed={guidedStepState(bundle)} />
        </>
      ) : null}
      {existing ? <LockBanner audit={existing} onUnlocked={() => window.location.reload()} /> : null}
      <SopCue step="setup" />
      <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <label className="grid gap-1 text-sm font-medium">
          RFA Centre
          {!customCentre ? (
            <select
              value={centreName}
              disabled={locked}
              onChange={(event) => {
                if (event.target.value === '__custom__') {
                  setCustomCentre(true);
                  setCentreName('');
                } else {
                  setCentreName(event.target.value);
                }
              }}
              className="min-h-12 rounded-xl border border-line px-3 font-normal"
            >
              <option value="">Select a centre</option>
              {TWE_CENTRES.map((centre) => (
                <option key={centre} value={centre}>
                  {centre}
                </option>
              ))}
              <option value="__custom__">Other centre...</option>
            </select>
          ) : (
            <input
              value={centreName}
              disabled={locked}
              onChange={(event) => setCentreName(event.target.value)}
              className="min-h-12 rounded-xl border border-line px-3 font-normal"
              placeholder="Enter centre name"
            />
          )}
        </label>
        {customCentre ? (
          <button
            type="button"
            className="justify-self-start text-sm font-semibold text-teal"
            onClick={() => setCustomCentre(false)}
          >
            Choose from the TWE centre list
          </button>
        ) : null}

        <SiteCheckInCard
          centreName={centreName}
          checkIn={siteCheckIn}
          disabled={locked}
          onCheckIn={(nextCheckIn) => void handleSiteCheckIn(nextCheckIn)}
        />

        <DateField label="Audit date" value={auditDate} onChange={setAuditDate} disabled={locked} />

        <label className="grid gap-1 text-sm font-medium">
          Document number (NN/YYYY)
          <input
            value={documentNumber}
            disabled={locked}
            onChange={(event) => {
              setDocumentTouched(true);
              setDocumentNumber(event.target.value);
            }}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>
        {warning ? <p className="text-sm font-medium text-maroon">{warning}</p> : null}

        <label className="grid gap-1 text-sm font-medium">
          Auditor name
          <input
            value={auditorName}
            disabled={locked}
            onChange={(event) => setAuditorName(event.target.value)}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Prepared for
          <input
            value={preparedFor}
            disabled={locked}
            onChange={(event) => setPreparedFor(event.target.value)}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Centre personnel present
          <textarea
            value={personnelPresent}
            disabled={locked}
            onChange={(event) => setPersonnelPresent(event.target.value)}
            rows={3}
            className="rounded-xl border border-line px-3 py-2 font-normal"
          />
        </label>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Audit type</legend>
          <div className="grid grid-cols-3 gap-2">
            {AUDIT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                disabled={locked}
                onClick={() => setAuditType(type)}
                className={`min-h-12 rounded-xl px-2 text-sm font-semibold ${
                  auditType === type ? 'bg-navy text-white' : 'border border-line bg-white'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </fieldset>

        {error ? <p className="text-sm font-medium text-maroon">{error}</p> : null}

        <button
          type="submit"
          disabled={locked}
          className="min-h-12 rounded-xl bg-teal text-base font-semibold text-white disabled:opacity-50"
        >
          {locked ? 'Audit locked' : 'Save & continue: Step 2 · Documents →'}
        </button>
      </form>
      {existing ? (
        <StepFooter
          previous={{ to: `/audits/${existing.id}`, label: 'Previous: Overview' }}
          next={{ to: `/audits/${existing.id}/documentation`, label: 'Next: Step 2 · Documents' }}
        />
      ) : null}
      {existing ? <DiscardAuditButton audit={existing} label="Discard this audit" variant="block" /> : null}
    </AppShell>
  );
}
