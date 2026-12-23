import { Link } from 'react-router-dom';
import { CHECKLIST_SECTIONS, type SectionId } from '../data/checklist';

export interface FlowTarget {
  to: string;
  label: string;
}

const CUES: Record<string, string> = {
  overview: 'Follow the 5 steps in order. Tap the button at the bottom of each step to continue.',
  setup: 'Step 1 of 5 · Confirm the centre, date, and auditor details, then continue to Documents.',
  docs: 'Step 2 of 5 · Check each required document and mark it Yes, No or N/A, then continue to the Site Audit.',
  site: 'Step 3 of 5 · Score each item below. Everything saves automatically to your device.',
  qr: 'Step 4 of 5 · Complete the Quality Review cases, then continue to Review & Sign-Off.',
  review: 'Step 5 of 5 · Check the scores and findings, export the reports, then mark the audit Completed.',
};

export function SopCue({ step }: { step: keyof typeof CUES }) {
  return (
    <p className="mb-3 flex items-start gap-2 rounded-xl bg-teal/10 px-3 py-2 text-sm font-medium text-teal-dark">
      <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal text-[11px] font-bold text-white">
        i
      </span>
      <span className="min-w-0">{CUES[step]}</span>
    </p>
  );
}

export function StepFooter({ previous, next }: { previous?: FlowTarget; next?: FlowTarget }) {
  return (
    <nav aria-label="Step navigation" className="mt-5 grid gap-2">
      {next ? (
        <Link
          to={next.to}
          className="flex min-h-12 w-full items-center justify-center rounded-xl bg-teal px-4 py-3 text-center text-base font-semibold text-white shadow-sm"
        >
          {next.label} →
        </Link>
      ) : null}
      {previous ? (
        <Link
          to={previous.to}
          className="flex min-h-11 w-full items-center justify-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-navy"
        >
          ← {previous.label}
        </Link>
      ) : null}
    </nav>
  );
}

export function sectionFlow(auditId: string, sectionId: SectionId): { previous: FlowTarget; next: FlowTarget } {
  const index = CHECKLIST_SECTIONS.findIndex((section) => section.id === sectionId);
  const previousSection = CHECKLIST_SECTIONS[index - 1];
  const nextSection = CHECKLIST_SECTIONS[index + 1];
  const base = '/audits/' + auditId;
  return {
    previous: previousSection
      ? { to: base + '/sections/' + previousSection.id, label: 'Previous: Section ' + previousSection.id + ' · ' + previousSection.name }
      : { to: base + '/documentation', label: 'Previous: Step 2 · Documents' },
    next: nextSection
      ? { to: base + '/sections/' + nextSection.id, label: 'Next: Section ' + nextSection.id + ' · ' + nextSection.name }
      : { to: base + '/qr', label: 'Next: Step 4 · QR Cases' },
  };
}
