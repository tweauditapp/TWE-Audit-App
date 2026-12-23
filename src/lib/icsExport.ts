import type { FollowUpRecord } from '../types';

function stampUtc(date = new Date()): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function dateValue(iso: string): string {
  return iso.replace(/-/g, '');
}

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function eventBlock(uid: string, date: string, summary: string, description: string): string {
  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stampUtc()}`,
    `DTSTART;VALUE=DATE:${dateValue(date)}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(description)}`,
    'END:VEVENT',
  ].join('\r\n');
}

export function buildFollowUpIcs(followUp: FollowUpRecord, includeMeetings = true): string {
  const events = [
    eventBlock(
      `${followUp.id}-action-plan@twe-audit`,
      followUp.actionPlanDueDate,
      `Action plan due: ${followUp.centreName}`,
      `The action plan for ${followUp.centreName} is due on this date.`,
    ),
  ];
  if (includeMeetings) {
    followUp.meetings.forEach((meeting, index) => {
      events.push(
        eventBlock(
          `${meeting.id}@twe-audit`,
          meeting.date,
          `Follow-up meeting ${index + 1}: ${followUp.centreName}`,
          `Scheduled follow-up meeting for ${followUp.centreName}.`,
        ),
      );
    });
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Work Expert//Audit App//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join(
    '\r\n',
  );
}

export function icsFilename(followUp: FollowUpRecord, kind: 'action-plan' | 'meetings' | 'all'): string {
  const centre = followUp.centreName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  return `${centre || 'RFA-Centre'}-${kind}.ics`;
}
