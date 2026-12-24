import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { LockIcon } from '../components/Icons';
import { DiscardAuditButton } from '../components/DiscardAuditButton';
import { resumePath } from '../lib/auditProgress';
import { isoToDisplay, yearOf } from '../lib/dates';
import { getPriorAudit, priorSubstandardMap } from '../lib/history';
import { scoreAudit, scoreHeadline } from '../lib/scoring';
import { restoreSampleAudit } from '../lib/seed';
import { AUDITS_CHANGED_EVENT, auditRepository } from '../storage/indexedDbRepository';
import { BackupStatusBanner } from '../components/BackupStatusBanner';
import { IosSafariTip } from '../components/IosSafariTip';
import type { AuditMeta, FollowUpRecord } from '../types';
import { isAuditDeletable, isAuditLocked } from '../types';

type HomeTab = 'active' | 'centre' | 'archive';

interface HomeRow {
  audit: AuditMeta;
  progress: number;
  itemsCompleted: number;
  itemsTotal: number;
  overall: number;
  percent: number;
  scoreState: 'unscored' | 'provisional' | 'final';
  headline: string;
  followUp: FollowUpRecord | null;
  redFlags: number;
}

export function AuditsHome() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<HomeRow[]>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<HomeTab>('active');
  const currentYear = String(new Date().getFullYear());
  const [year, setYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const audits = await auditRepository.listAudits();
    const next: HomeRow[] = [];
    for (const audit of audits) {
      const bundle = await auditRepository.getBundle(audit.id);
      if (!bundle) continue;
      const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
      const prior = await getPriorAudit(bundle.audit);
      next.push({
        audit,
        progress: score.completionPercent,
        itemsCompleted: score.itemsCompleted,
        itemsTotal: score.itemsTotal,
        overall: score.overall,
        percent: score.percent,
        scoreState: score.scoreState,
        headline: scoreHeadline(score),
        followUp: bundle.followUp,
        redFlags: priorSubstandardMap(prior).size,
      });
    }
    setRows(next);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
    // Refresh automatically when a cloud pull brings in audits from another device or browser.
    const onChanged = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener(AUDITS_CHANGED_EVENT, onChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(AUDITS_CHANGED_EVENT, onChanged);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const years = useMemo(() => {
    const values = [...new Set(rows.map((row) => yearOf(row.audit.auditDate)).filter(Boolean))];
    return values.sort().reverse();
  }, [rows]);

  const matchesQuery = (row: HomeRow) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      row.audit.centreName.toLowerCase().includes(q) ||
      row.audit.auditorName.toLowerCase().includes(q) ||
      row.audit.documentNumber.toLowerCase().includes(q)
    );
  };

  const inProgress = rows.filter(
    (row) =>
      matchesQuery(row) &&
      !row.audit.isArchived &&
      (row.audit.status === 'Draft' || row.audit.status === 'In Progress'),
  );
  const completedAll = rows.filter(
    (row) =>
      matchesQuery(row) &&
      !row.audit.isArchived &&
      (row.audit.status === 'Completed' || row.audit.status === 'Exported'),
  );
  const completedThisYear = completedAll.filter((row) => year === 'all' || yearOf(row.audit.auditDate) === year);
  const hiddenByYear = year === 'all' ? 0 : completedAll.length - completedThisYear.length;
  const archived = rows.filter(
    (row) =>
      matchesQuery(row) &&
      (row.audit.isArchived || yearOf(row.audit.auditDate) < String(new Date().getFullYear())),
  );

  const byCentre = useMemo(() => {
    const groups = new Map<string, HomeRow[]>();
    for (const row of rows.filter(matchesQuery)) {
      const list = groups.get(row.audit.centreName) ?? [];
      list.push(row);
      groups.set(row.audit.centreName, list);
    }
    return [...groups.entries()]
      .map(([centre, audits]) => ({
        centre,
        audits: audits.sort((a, b) => a.audit.auditDate.localeCompare(b.audit.auditDate)),
      }))
      .sort((a, b) => a.centre.localeCompare(b.centre));
  }, [rows, query]);

  async function remove(row: HomeRow) {
    if (!isAuditDeletable(row.audit)) {
      const confirmed = window.confirm('Archive this completed audit? It stays available for history and red flags.');
      if (!confirmed) return;
      await auditRepository.archiveAudit(row.audit.id, true);
    } else {
      const confirmed = window.confirm('Delete this draft audit and its photos from this device?');
      if (!confirmed) return;
      await auditRepository.deleteAudit(row.audit.id);
    }
    await refresh();
  }

  function scorePill(row: HomeRow) {
    const tone =
      row.scoreState === 'unscored'
        ? 'bg-slate-bg text-navy'
        : row.scoreState === 'provisional'
          ? 'bg-risk-m/20 text-ink'
          : row.percent >= 80
            ? 'bg-risk-l text-white'
            : 'bg-risk-h text-white';
    return <span className={`rounded-full px-2 py-1 text-xs font-semibold ${tone}`}>{row.headline}</span>;
  }

  async function continueAudit(id: string) {
    const bundle = await auditRepository.getBundle(id);
    navigate(bundle ? resumePath(bundle) : '/audits/' + id);
  }

  return (
    <AppShell
      title="RFA Centre audits"
      subtitle="Offline-first annual compliance audits"
      actions={
        <Link
          to="/audits/new"
          className="inline-flex min-h-11 items-center rounded-lg bg-teal px-4 text-sm font-semibold text-white"
        >
          <span className="md:hidden">+ New</span>
          <span className="hidden md:inline">+ New Audit</span>
        </Link>
      }
    >
      <IosSafariTip />
      <BackupStatusBanner />

      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ['active', 'Active & This Year'],
            ['centre', 'By Centre'],
            ['archive', 'Archive'],
          ] as Array<[HomeTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${
              tab === id ? 'bg-navy text-white' : 'border border-line bg-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search centre, auditor or document no."
          className="min-h-12 rounded-xl border border-line bg-white px-4"
        />
        {tab === 'active' ? (
          <select
            value={year}
            onChange={(event) => setYear(event.target.value)}
            className="min-h-12 rounded-xl border border-line bg-white px-3"
          >
            <option value="all">All years</option>
            {[...new Set([...(years.length ? years : []), currentYear, ...(year !== 'all' ? [year] : [])])]
              .sort()
              .reverse()
              .map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
          </select>
        ) : null}
      </div>

      {loading ? <p className="text-muted">Loading audits stored on this device...</p> : null}

      {!loading && rows.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-line">
          <p className="font-medium">No audits stored on this device yet.</p>
          <button
            type="button"
            className="mt-4 min-h-11 rounded-lg bg-navy px-4 text-sm font-semibold text-white"
            onClick={() => {
              void restoreSampleAudit().then(() => refresh());
            }}
          >
            Restore sample audit
          </button>
        </div>
      ) : null}

      {tab === 'active' ? (
        <div className="grid gap-6">
          <section>
            <h2 className="mb-3 text-lg font-semibold text-navy">In Progress</h2>
            <div className="grid gap-3">
              {inProgress.length === 0 ? (
                <p className="rounded-2xl bg-white p-4 text-sm text-muted shadow-sm ring-1 ring-line">
                  No audits are in progress. Start a new audit when the next centre visit begins.
                </p>
              ) : (
                inProgress.map((row) => (
                  <article key={row.audit.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold text-navy">{row.audit.centreName}</h3>
                        <p className="text-sm text-muted">
                          {isoToDisplay(row.audit.auditDate)} · Doc {row.audit.documentNumber} · {row.itemsCompleted}/
                          {row.itemsTotal} reviewed
                        </p>
                      </div>
                      {scorePill(row)}
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-bg">
                      <div className="h-full rounded-full bg-teal" style={{ width: `${row.progress}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-muted">
                      Last saved {new Date(row.audit.updatedAt).toLocaleString('en-ZA')}
                    </p>
                    <button
                      type="button"
                      className="mt-4 min-h-12 w-full rounded-xl bg-teal text-sm font-semibold text-white"
                      onClick={() => void continueAudit(row.audit.id)}
                    >
                      Continue Audit
                    </button>
                    <DiscardAuditButton audit={row.audit} onDiscarded={() => refresh()} />
                  </article>
                ))
              )}
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold text-navy">
              Completed ({year === 'all' ? 'All years' : year})
            </h2>
            {hiddenByYear > 0 ? (
              <div
                className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-navy"
                data-testid="hidden-years-notice"
              >
                <span className="min-w-0">
                  {hiddenByYear} audit{hiddenByYear === 1 ? '' : 's'} from other years{' '}
                  {hiddenByYear === 1 ? 'is' : 'are'} hidden by the {year} filter.
                </span>
                <button
                  type="button"
                  className="min-h-9 shrink-0 rounded-lg bg-navy px-3 text-sm font-semibold text-white"
                  onClick={() => setYear('all')}
                >
                  Show all years
                </button>
              </div>
            ) : null}
            <div className="grid gap-2">
              {completedThisYear.map((row) => (
                <article
                  key={row.audit.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-3 shadow-sm ring-1 ring-line"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">
                      {isAuditLocked(row.audit) ? <LockIcon className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" /> : null}
                      {row.audit.centreName}
                    </p>
                    <p className="text-xs text-muted">
                      {row.audit.documentNumber} · {isoToDisplay(row.audit.auditDate)} ·{' '}
                      {row.followUp?.actionPlanStatus ?? 'Pending'}
                    </p>
                  </div>
                  {scorePill(row)}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="min-h-11 rounded-lg bg-navy px-3 text-sm font-semibold text-white"
                      onClick={() => navigate(`/audits/${row.audit.id}`)}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold"
                      onClick={() => navigate(`/audits/${row.audit.id}/review`)}
                    >
                      Export
                    </button>
                    <button
                      type="button"
                      className="min-h-11 rounded-lg border border-maroon px-3 text-sm font-semibold text-maroon"
                      onClick={() => void remove(row)}
                    >
                      Archive
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'centre' ? (
        <div className="grid gap-3">
          {byCentre.map((group) => (
            <article key={group.centre} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-navy">{group.centre}</h2>
                <Link
                  to={`/audits/new?centre=${encodeURIComponent(group.centre)}`}
                  className="inline-flex min-h-11 items-center rounded-lg bg-teal px-3 text-sm font-semibold text-white"
                >
                  New Audit for Centre
                </Link>
              </div>
              <ol className="mt-3 grid gap-2">
                {group.audits.map((row, index) => {
                  const previous = group.audits[index - 1];
                  const delta =
                    previous && row.scoreState === 'final' && previous.scoreState === 'final'
                      ? Math.round((row.percent - previous.percent) * 10) / 10
                      : null;
                  return (
                    <li key={row.audit.id} className="rounded-xl bg-slate-bg px-3 py-2 text-sm">
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() => navigate(`/audits/${row.audit.id}`)}
                      >
                        <span className="font-semibold">
                          {yearOf(row.audit.auditDate)} · {isoToDisplay(row.audit.auditDate)}
                        </span>
                        <span className="mt-1 block text-muted">
                          {row.headline}
                          {delta !== null ? ` · ${delta > 0 ? '+' : ''}${delta} pts` : ''}
                          {row.redFlags ? ` · ${row.redFlags} red flag${row.redFlags === 1 ? '' : 's'}` : ''}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </article>
          ))}
        </div>
      ) : null}

      {tab === 'archive' ? (
        <div className="grid gap-2">
          {archived.map((row) => (
            <article
              key={row.audit.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-3 shadow-sm ring-1 ring-line"
            >
              <div>
                <p className="font-semibold text-navy">{row.audit.centreName}</p>
                <p className="text-xs text-muted">
                  {isoToDisplay(row.audit.auditDate)} · {row.audit.documentNumber} · {row.headline}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-navy px-3 text-sm font-semibold text-white"
                  onClick={() => navigate(`/audits/${row.audit.id}`)}
                >
                  Open
                </button>
                {row.audit.isArchived ? (
                  <button
                    type="button"
                    className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold"
                    onClick={() => {
                      void auditRepository.archiveAudit(row.audit.id, false).then(() => refresh());
                    }}
                  >
                    Restore
                  </button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </AppShell>
  );
}
