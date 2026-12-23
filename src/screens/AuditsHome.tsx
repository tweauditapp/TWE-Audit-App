import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { isoToDisplay } from '../lib/dates';
import { scoreAudit } from '../lib/scoring';
import { restoreSampleAudit } from '../lib/seed';
import { auditRepository } from '../storage/indexedDbRepository';
import type { AuditMeta, AuditStatus } from '../types';

interface HomeRow {
  audit: AuditMeta;
  progress: number;
  overall: number;
  percent: number;
}

export function AuditsHome() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<HomeRow[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'All' | AuditStatus>('All');
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const audits = await auditRepository.listAudits();
    const next: HomeRow[] = [];
    for (const audit of audits) {
      const bundle = await auditRepository.getBundle(audit.id);
      if (!bundle) continue;
      const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
      next.push({
        audit,
        progress: Math.round((score.itemsCompleted / score.itemsTotal) * 100),
        overall: score.overall,
        percent: score.percent,
      });
    }
    setRows(next);
    setLoading(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesStatus = status === 'All' || row.audit.status === status;
      const matchesQuery =
        !q ||
        row.audit.centreName.toLowerCase().includes(q) ||
        row.audit.auditorName.toLowerCase().includes(q) ||
        row.audit.documentNumber.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [rows, query, status]);

  async function duplicate(id: string) {
    const bundle = await auditRepository.getBundle(id);
    if (!bundle) return;
    const newId = crypto.randomUUID();
    const stamp = new Date().toISOString();
    await auditRepository.replaceBundle({
      audit: {
        ...bundle.audit,
        id: newId,
        centreName: `${bundle.audit.centreName} (copy)`,
        status: 'Draft',
        isSample: false,
        createdAt: stamp,
        updatedAt: stamp,
      },
      responses: bundle.responses.map((response) => ({
        ...response,
        id: `${newId}:${response.itemNumber}`,
        auditId: newId,
        updatedAt: stamp,
      })),
      photos: bundle.photos.map((photo) => ({
        ...photo,
        id: crypto.randomUUID(),
        auditId: newId,
      })),
      documentationItems: bundle.documentationItems.map((item) => ({
        ...item,
        id: `${newId}:${item.id.split(':').slice(1).join(':') || item.id}`,
        auditId: newId,
        updatedAt: stamp,
      })),
      docAttachments: [],
      qrReview: bundle.qrReview
        ? { ...bundle.qrReview, auditId: newId, updatedAt: stamp }
        : null,
      followUp: bundle.followUp
        ? {
            ...bundle.followUp,
            id: `followup-${newId}`,
            auditId: newId,
            centreName: `${bundle.audit.centreName} (copy)`,
            updatedAt: stamp,
          }
        : null,
    });
    await refresh();
  }

  async function remove(id: string) {
    const confirmed = window.confirm('Delete this audit and its photos from this device?');
    if (!confirmed) return;
    await auditRepository.deleteAudit(id);
    await refresh();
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
          + New Audit
        </Link>
      }
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search centre, auditor or document no."
          className="min-h-12 rounded-xl border border-line bg-white px-4"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as 'All' | AuditStatus)}
          className="min-h-12 rounded-xl border border-line bg-white px-3"
        >
          <option>All</option>
          <option>Draft</option>
          <option>Completed</option>
          <option>Exported</option>
        </select>
      </div>

      {loading ? <p className="text-muted">Loading audits stored on this device...</p> : null}

      {!loading && filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-line">
          <p className="font-medium">No audits match this filter.</p>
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

      <div className="grid gap-3">
        {filtered.map((row) => (
          <article
            key={row.audit.id}
            className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-navy">{row.audit.centreName}</h2>
                  {row.audit.isSample ? (
                    <span className="rounded-full bg-maroon px-2 py-0.5 text-xs font-semibold text-white">
                      Sample
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {isoToDisplay(row.audit.auditDate)} · {row.audit.auditType} · Doc {row.audit.documentNumber}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-navy">
                  {row.overall}/140
                </p>
                <p className="text-sm font-semibold">{row.percent}%</p>
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-bg">
              <div
                className="h-full rounded-full bg-teal"
                style={{ width: `${row.progress}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="font-medium">{row.audit.status}</span>
              <span className="text-muted">{row.progress}% complete</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-lg bg-navy px-4 text-sm font-semibold text-white"
                onClick={() => navigate(`/audits/${row.audit.id}`)}
              >
                Open
              </button>
              <button
                type="button"
                className="min-h-11 rounded-lg border border-line px-4 text-sm font-semibold"
                onClick={() => navigate(`/audits/${row.audit.id}/setup`)}
              >
                Setup
              </button>
              <button
                type="button"
                className="min-h-11 rounded-lg border border-line px-4 text-sm font-semibold"
                onClick={() => void duplicate(row.audit.id)}
              >
                Duplicate
              </button>
              <button
                type="button"
                className="min-h-11 rounded-lg border border-maroon px-4 text-sm font-semibold text-maroon"
                onClick={() => void remove(row.audit.id)}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </AppShell>
  );
}
