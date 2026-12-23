import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DateField } from '../components/DateField';
import { isoToDisplay, nowIso } from '../lib/dates';
import { downloadBlob } from '../lib/images';
import { buildFollowUpIcs, icsFilename } from '../lib/icsExport';
import {
  derivedActionPlanStatus,
  derivedMeetingStatus,
  followUpIntervalMonths,
  recalculateFollowUpSchedule,
} from '../lib/followUp';
import { scoreAudit, scoreHeadline } from '../lib/scoring';
import { auditRepository } from '../storage/indexedDbRepository';
import type { ActionPlanStatus, AuditMeta, FollowUpRecord, MeetingStatus } from '../types';

interface FollowUpRow {
  audit: AuditMeta;
  followUp: FollowUpRecord;
  percent: number;
  headline: string;
}

export function FollowUps() {
  const [rows, setRows] = useState<FollowUpRow[]>([]);

  async function refresh() {
    const audits = await auditRepository.listAudits();
    const next: FollowUpRow[] = [];
    for (const audit of audits) {
      if (audit.status === 'Draft' || audit.status === 'In Progress') continue;
      const bundle = await auditRepository.getBundle(audit.id);
      if (!bundle?.followUp) continue;
      const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
      if (score.scoreState !== 'final') continue;
      next.push({
        audit,
        followUp: bundle.followUp,
        percent: score.percent,
        headline: scoreHeadline(score),
      });
    }
    setRows(next.sort((a, b) => a.followUp.actionPlanDueDate.localeCompare(b.followUp.actionPlanDueDate)));
  }

  useEffect(() => {
    void refresh();
  }, []);

  const banners = useMemo(() => {
    const overdue: string[] = [];
    const upcoming: string[] = [];
    for (const row of rows) {
      const status = derivedActionPlanStatus(row.followUp.actionPlanDueDate, row.followUp.actionPlanStatus);
      if (status === 'Overdue') {
        overdue.push(`${row.audit.centreName}: action plan was due ${isoToDisplay(row.followUp.actionPlanDueDate)}.`);
      } else if (status === 'Pending') {
        upcoming.push(`${row.audit.centreName}: action plan due ${isoToDisplay(row.followUp.actionPlanDueDate)}.`);
      }
      for (const meeting of row.followUp.meetings) {
        const meetingStatus = derivedMeetingStatus(meeting.date, meeting.status);
        if (meetingStatus === 'Overdue') {
          overdue.push(`${row.audit.centreName}: follow-up meeting was due ${isoToDisplay(meeting.date)}.`);
        } else if (meetingStatus === 'Scheduled' || meetingStatus === 'Rescheduled') {
          upcoming.push(`${row.audit.centreName}: follow-up meeting on ${isoToDisplay(meeting.date)}.`);
        }
      }
    }
    return { overdue, upcoming };
  }, [rows]);

  async function updateDueDate(row: FollowUpRow, iso: string) {
    const next = recalculateFollowUpSchedule(
      { ...row.followUp, actionPlanDueDate: iso, updatedAt: nowIso() },
      row.percent,
    );
    await auditRepository.saveFollowUp(next);
    await refresh();
  }

  async function updateStatus(row: FollowUpRow, status: ActionPlanStatus) {
    const next = { ...row.followUp, actionPlanStatus: status, updatedAt: nowIso() };
    await auditRepository.saveFollowUp(next);
    await refresh();
  }

  async function updateMeeting(
    row: FollowUpRow,
    meetingId: string,
    patch: { date?: string; status?: MeetingStatus },
  ) {
    const next = {
      ...row.followUp,
      meetings: row.followUp.meetings.map((meeting) =>
        meeting.id === meetingId
          ? {
              ...meeting,
              ...patch,
              dateManuallyEdited: patch.date ? true : meeting.dateManuallyEdited,
              status: patch.status ?? (patch.date ? 'Rescheduled' : meeting.status),
            }
          : meeting,
      ),
      updatedAt: nowIso(),
    };
    await auditRepository.saveFollowUp(next);
    await refresh();
  }

  function downloadIcs(row: FollowUpRow, kind: 'action-plan' | 'all') {
    const ics = buildFollowUpIcs(row.followUp, kind === 'all');
    downloadBlob(new Blob([ics], { type: 'text/calendar' }), icsFilename(row.followUp, kind === 'all' ? 'all' : 'action-plan'));
  }

  return (
    <AppShell title="Follow-ups and reminders" subtitle="Action plans and meetings for completed audits" backTo="/">
      {banners.overdue.length ? (
        <section className="mb-4 rounded-2xl bg-maroon px-4 py-3 text-white">
          <h2 className="font-semibold">Overdue reminders</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {banners.overdue.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {banners.upcoming.length ? (
        <section className="mb-4 rounded-2xl bg-teal px-4 py-3 text-white">
          <h2 className="font-semibold">Upcoming reminders</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {banners.upcoming.slice(0, 8).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-3">
        {rows.map((row) => {
          const status = derivedActionPlanStatus(row.followUp.actionPlanDueDate, row.followUp.actionPlanStatus);
          const interval = followUpIntervalMonths(row.percent);
          return (
            <article key={row.audit.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-navy">{row.audit.centreName}</h2>
                  <p className="text-sm text-muted">
                    {isoToDisplay(row.audit.auditDate)} · {row.headline} · every {interval} month
                    {interval === 1 ? '' : 's'}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold text-white ${
                    status === 'Overdue' ? 'bg-maroon' : status === 'Received' ? 'bg-risk-l' : 'bg-navy'
                  }`}
                >
                  {status}
                </span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <DateField
                  label="Action plan due date"
                  value={row.followUp.actionPlanDueDate}
                  onChange={(iso) => void updateDueDate(row, iso)}
                />
                <label className="grid gap-1 text-sm font-medium">
                  Action plan status
                  <select
                    value={row.followUp.actionPlanStatus}
                    onChange={(event) => void updateStatus(row, event.target.value as ActionPlanStatus)}
                    className="min-h-12 rounded-xl border border-line px-3 font-normal"
                  >
                    <option>Pending</option>
                    <option>Received</option>
                    <option>Overdue</option>
                  </select>
                </label>
              </div>
              <div className="mt-3 grid gap-3">
                {row.followUp.meetings.map((meeting, index) => (
                  <div key={meeting.id} className="grid gap-2 rounded-lg bg-slate-bg p-3 sm:grid-cols-[1fr_auto]">
                    <DateField
                      label={`Meeting ${index + 1}`}
                      value={meeting.date}
                      onChange={(iso) => void updateMeeting(row, meeting.id, { date: iso })}
                    />
                    <label className="grid gap-1 text-sm font-medium">
                      Meeting status
                      <select
                        value={meeting.status === 'Overdue' ? 'Scheduled' : meeting.status}
                        onChange={(event) =>
                          void updateMeeting(row, meeting.id, { status: event.target.value as MeetingStatus })
                        }
                        className="min-h-12 rounded-xl border border-line px-3 font-normal"
                      >
                        <option>Scheduled</option>
                        <option>Completed</option>
                        <option>Rescheduled</option>
                      </select>
                    </label>
                    <p className="text-xs text-muted sm:col-span-2">
                      Shown status: {derivedMeetingStatus(meeting.date, meeting.status)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => downloadIcs(row, 'action-plan')}
                  className="min-h-11 rounded-lg bg-navy px-3 text-sm font-semibold text-white"
                >
                  Add to Calendar (.ics)
                </button>
                <button
                  type="button"
                  onClick={() => downloadIcs(row, 'all')}
                  className="min-h-11 rounded-lg border border-line px-3 text-sm font-semibold"
                >
                  Add meetings to Calendar (.ics)
                </button>
                <Link
                  to={`/audits/${row.audit.id}/review`}
                  className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-semibold"
                >
                  Open audit
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </AppShell>
  );
}
