import { useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { newId, nowIso } from '../lib/dates';
import { currentActor } from '../lib/identity';
import { downloadBlob } from '../lib/images';
import { auditRepository } from '../storage/indexedDbRepository';
import type { IssueCategory, IssueReport } from '../types';

const CATEGORIES: IssueCategory[] = [
  'Bug / Broken button',
  'Scoring / Formula',
  'Export (Excel/Word)',
  'Photos / Offline',
  'Suggestion',
];

const APP_VERSION = '2.0.0';

function structuredReport(report: IssueReport): string {
  return [
    'The Work Expert Audit App issue report',
    `Category: ${report.category}`,
    `Trying to do: ${report.tryingToDo}`,
    `What happened: ${report.happenedInstead}`,
    `Screen: ${report.route}`,
    `Centre: ${report.centreName || 'n/a'}`,
    `Audit ID: ${report.auditId || 'n/a'}`,
    `Item: ${report.itemNumber ?? 'n/a'}`,
    `Online: ${report.online ? 'yes' : 'no'}`,
    `App version: ${report.appVersion}`,
    `Device: ${report.userAgent}`,
    `Reported by: ${report.createdByName || report.createdByEmail || 'Local auditor'}`,
    `Time: ${report.createdAt}`,
  ].join('\n');
}

export function ReportIssueModal({
  open,
  onClose,
  centreName = '',
  itemNumber = null,
}: {
  open: boolean;
  onClose: () => void;
  centreName?: string;
  itemNumber?: number | null;
}) {
  const location = useLocation();
  const params = useParams();
  const [category, setCategory] = useState<IssueCategory>('Bug / Broken button');
  const [tryingToDo, setTryingToDo] = useState('');
  const [happenedInstead, setHappenedInstead] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState<IssueReport | null>(null);

  const context = useMemo(
    () => ({
      route: `${location.pathname}${location.search}`,
      auditId: params.auditId ?? '',
      online: navigator.onLine,
      userAgent: navigator.userAgent,
    }),
    [location.pathname, location.search, params.auditId],
  );

  if (!open) return null;

  async function saveReport() {
    if (!tryingToDo.trim() || !happenedInstead.trim()) {
      setMessage('Please say what you were trying to do and what happened instead.');
      return;
    }
    const actor = currentActor();
    const report: IssueReport = {
      id: newId(),
      category,
      tryingToDo: tryingToDo.trim(),
      happenedInstead: happenedInstead.trim(),
      screenshotName: file?.name ?? '',
      screenshotMimeType: file?.type ?? '',
      screenshotBlob: file,
      route: context.route,
      centreName,
      auditId: context.auditId,
      itemNumber,
      online: context.online,
      appVersion: APP_VERSION,
      userAgent: context.userAgent,
      createdAt: nowIso(),
      createdByUserId: actor.userId,
      createdByEmail: actor.email,
      createdByName: actor.name,
      syncedAt: '',
    };
    await auditRepository.saveIssueReport(report);
    setSaved(report);
    setMessage('Saved on this device. It will sync when you are signed in and online.');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 p-4 sm:items-center">
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-navy">Report an issue</h2>
            <p className="mt-1 text-sm text-muted">
              The app captures the current screen, centre and device details for you.
            </p>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 shrink-0 whitespace-nowrap rounded-lg border border-line px-3.5 text-sm font-semibold">
            Close
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {CATEGORIES.map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => setCategory(entry)}
              className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${
                category === entry ? 'bg-navy text-white' : 'border border-line'
              }`}
            >
              {entry}
            </button>
          ))}
        </div>

        <label className="mt-4 grid gap-1 text-sm font-medium">
          What were you trying to do?
          <textarea
            value={tryingToDo}
            onChange={(event) => setTryingToDo(event.target.value)}
            rows={3}
            className="rounded-xl border border-line px-3 py-2 font-normal"
          />
        </label>
        <label className="mt-3 grid gap-1 text-sm font-medium">
          What happened instead?
          <textarea
            value={happenedInstead}
            onChange={(event) => setHappenedInstead(event.target.value)}
            rows={3}
            className="rounded-xl border border-line px-3 py-2 font-normal"
          />
        </label>
        <label className="mt-3 grid gap-1 text-sm font-medium">
          Optional screenshot
          <input
            type="file"
            accept="image/*"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>

        <p className="mt-3 rounded-xl bg-slate-bg px-3 py-2 text-xs text-muted">
          {context.route} · {centreName || 'No centre'} · {context.online ? 'Online' : 'Offline'} · v{APP_VERSION}
        </p>

        {message ? <p className="mt-3 text-sm font-medium text-teal-dark">{message}</p> : null}

        <div className="mt-4 grid gap-2">
          <button
            type="button"
            onClick={() => void saveReport()}
            className="min-h-12 rounded-xl bg-teal text-sm font-semibold text-white"
          >
            Save report on this device
          </button>
          {saved ? (
            <>
              <button
                type="button"
                className="min-h-12 rounded-xl border border-line text-sm font-semibold"
                onClick={() => {
                  void navigator.clipboard.writeText(structuredReport(saved));
                  setMessage('Structured report copied.');
                }}
              >
                Copy structured report
              </button>
              <button
                type="button"
                className="min-h-12 rounded-xl border border-line text-sm font-semibold"
                onClick={() => {
                  const body = encodeURIComponent(structuredReport(saved));
                  window.location.href = `mailto:?subject=${encodeURIComponent('TWE Audit App issue')}&body=${body}`;
                }}
              >
                Email report
              </button>
              <button
                type="button"
                className="min-h-12 rounded-xl border border-line text-sm font-semibold"
                onClick={() => {
                  downloadBlob(new Blob([structuredReport(saved)], { type: 'text/plain' }), `twe-issue-${saved.id}.txt`);
                }}
              >
                Download report
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
