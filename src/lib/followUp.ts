import { addMonthsIso, isBeforeToday, newId } from './dates';
import type { ActionPlanStatus, FollowUpRecord, MeetingStatus } from '../types';

export function followUpIntervalMonths(percent: number): number {
  if (percent < 80) return 2;
  if (percent < 90) return 3;
  return 12;
}

export function defaultActionPlanDueDate(auditDate: string): string {
  return addMonthsIso(auditDate, 2);
}

export function derivedActionPlanStatus(
  dueDate: string,
  stored: ActionPlanStatus,
): ActionPlanStatus {
  if (stored === 'Received') return 'Received';
  if (isBeforeToday(dueDate)) return 'Overdue';
  return 'Pending';
}

export function derivedMeetingStatus(date: string, stored: MeetingStatus): MeetingStatus {
  if (stored === 'Completed') return 'Completed';
  if (isBeforeToday(date)) return 'Overdue';
  return 'Scheduled';
}

export function buildFollowUpSchedule(
  auditId: string,
  centreName: string,
  auditDate: string,
  percent: number,
  existing?: FollowUpRecord | null,
): FollowUpRecord {
  const due = existing?.actionPlanDueDate || defaultActionPlanDueDate(auditDate);
  const interval = followUpIntervalMonths(percent);
  const meetings =
    existing?.meetings?.length
      ? existing.meetings
      : [1, 2, 3].map((step) => ({
          id: newId(),
          date: addMonthsIso(due, interval * step),
          status: 'Scheduled' as const,
        }));
  return {
    id: existing?.id ?? `followup-${auditId}`,
    auditId,
    centreName,
    actionPlanDueDate: due,
    actionPlanStatus: existing?.actionPlanStatus ?? 'Pending',
    meetings,
    updatedAt: new Date().toISOString(),
  };
}
