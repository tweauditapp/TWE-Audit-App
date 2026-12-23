import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { TWE_CENTRES } from '../data/centres';
import { displayToIso, isoToDisplay, newId, nowIso, todayIsoDate } from '../lib/dates';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditMeta, AuditType } from '../types';

const AUDIT_TYPES: AuditType[] = ['Annual', 'Out-of-Cycle', 'Follow-Up'];

export function AuditSetup() {
  const { auditId } = useParams();
  const navigate = useNavigate();
  const isNew = !auditId || auditId === 'new';
  const [centreName, setCentreName] = useState('');
  const [customCentre, setCustomCentre] = useState(false);
  const [auditDate, setAuditDate] = useState(isoToDisplay(todayIsoDate()));
  const [documentNumber, setDocumentNumber] = useState('01/2027');
  const [auditorName, setAuditorName] = useState('');
  const [personnelPresent, setPersonnelPresent] = useState('');
  const [preparedFor, setPreparedFor] = useState('');
  const [auditType, setAuditType] = useState<AuditType>('Annual');
  const [error, setError] = useState('');
  const [existing, setExisting] = useState<AuditMeta | null>(null);

  useEffect(() => {
    if (isNew) return;
    void auditRepository.getAudit(auditId!).then((audit) => {
      if (!audit) {
        setError('This audit could not be found on this device.');
        return;
      }
      setExisting(audit);
      setCentreName(audit.centreName);
      setCustomCentre(!TWE_CENTRES.includes(audit.centreName as (typeof TWE_CENTRES)[number]));
      setAuditDate(isoToDisplay(audit.auditDate));
      setDocumentNumber(audit.documentNumber);
      setAuditorName(audit.auditorName);
      setPersonnelPresent(audit.personnelPresent);
      setPreparedFor(audit.preparedFor);
      setAuditType(audit.auditType);
    });
  }, [auditId, isNew]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const iso = displayToIso(auditDate);
    if (!centreName.trim()) {
      setError('Enter the RFA Centre name.');
      return;
    }
    if (!iso) {
      setError('Enter the audit date as DD/MM/YYYY.');
      return;
    }
    const stamp = nowIso();
    const audit: AuditMeta = {
      id: existing?.id ?? newId(),
      centreName: centreName.trim(),
      auditDate: iso,
      documentNumber: documentNumber.trim() || '01/2027',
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
    };
    await auditRepository.saveAudit(audit);
    navigate(`/audits/${audit.id}`);
  }

  return (
    <AppShell
      title={isNew ? 'New audit' : 'Audit setup'}
      subtitle="Centre details for the Excel report header"
      backTo={isNew ? '/' : `/audits/${auditId}`}
    >
      <form onSubmit={(event) => void onSubmit(event)} className="grid gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
        <label className="grid gap-1 text-sm font-medium">
          RFA Centre
          {!customCentre ? (
            <select
              value={centreName}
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

        <label className="grid gap-1 text-sm font-medium">
          Audit date (DD/MM/YYYY)
          <input
            value={auditDate}
            onChange={(event) => setAuditDate(event.target.value)}
            inputMode="numeric"
            placeholder="DD/MM/YYYY"
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Document number
          <input
            value={documentNumber}
            onChange={(event) => setDocumentNumber(event.target.value)}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Auditor name
          <input
            value={auditorName}
            onChange={(event) => setAuditorName(event.target.value)}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Prepared for
          <input
            value={preparedFor}
            onChange={(event) => setPreparedFor(event.target.value)}
            className="min-h-12 rounded-xl border border-line px-3 font-normal"
          />
        </label>

        <label className="grid gap-1 text-sm font-medium">
          Centre personnel present
          <textarea
            value={personnelPresent}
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
          className="min-h-12 rounded-xl bg-teal text-base font-semibold text-white"
        >
          Save and open audit
        </button>
      </form>
    </AppShell>
  );
}
