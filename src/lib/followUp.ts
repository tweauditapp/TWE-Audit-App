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
  if (stored === 'Rescheduled') return isBeforeToday(date) ? 'Overdue' : 'Rescheduled';
  if (isBeforeToday(date)) return 'Overdue';
  return 'Scheduled';
}

export function scheduledMeetings(
  dueDate: string,
  percent: number,
  existing?: FollowUpRecord['meetings'],
): FollowUpRecord['meetings'] {
  const interval = followUpIntervalMonths(percent);
  return [1, 2, 3].map((step, index) => {
    const previous = existing?.[index];
    if (previous?.dateManuallyEdited) {
      return {
        ...previous,
        dateManuallyEdited: true,
      };
    }
    return {
      id: previous?.id ?? newId(),
      date: addMonthsIso(dueDate, interval * step),
      status: previous?.status === 'Completed' ? 'Completed' : previous?.status === 'Rescheduled' ? 'Rescheduled' : 'Scheduled',
      dateManuallyEdited: false,
    };
  });
}

export function buildFollowUpSchedule(
  auditId: string,
  centreName: string,
  auditDate: string,
  percent: number,
  existing?: FollowUpRecord | null,
): FollowUpRecord {
  const due = existing?.actionPlanDueDate || defaultActionPlanDueDate(auditDate);
  const meetings = existing?.meetings?.length
    ? existing.meetings.map((meeting) => ({
        ...meeting,
        dateManuallyEdited: Boolean(meeting.dateManuallyEdited),
      }))
    : scheduledMeetings(due, percent);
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

export function recalculateFollowUpSchedule(
  followUp: FollowUpRecord,
  percent: number,
): FollowUpRecord {
  return {
    ...followUp,
    meetings: scheduledMeetings(followUp.actionPlanDueDate, percent, followUp.meetings),
    updatedAt: new Date().toISOString(),
  };
}
