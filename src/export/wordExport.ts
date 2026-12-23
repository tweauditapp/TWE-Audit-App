import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { CHECKLIST_SECTIONS, ITEM_BY_NUMBER } from '../data/checklist';
import { qrCompliance, qrTotalScore, QR_CATEGORIES } from '../data/qr';
import {
  canvasToPngBytes,
  drawBarChart,
  drawLineChart,
  SECTION_LINE_COLOURS,
} from '../lib/charts';
import { isoToDisplay } from '../lib/dates';
import { followUpIntervalMonths } from '../lib/followUp';
import { listCentreHistory } from '../lib/history';
import { accreditationLabel, isFlagged, scoreAudit, scoreHeadline } from '../lib/scoring';
import type { AuditBundle } from '../types';

const NAVY = '1B2A3A';
const MAROON = '761512';
const TEAL = '1F6F6A';

async function loadLogo(): Promise<Uint8Array | null> {
  try {
    const response = await fetch('/twe-logo.png');
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return null;
  }
}

function heading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 280, after: 120 },
    children: [new TextRun({ text, bold: true, color: NAVY, font: 'Calibri', size: 32 })],
  });
}

function body(text: string, options?: { bold?: boolean; color?: string }): Paragraph {
  return new Paragraph({
    spacing: { after: 120 },
    children: [
      new TextRun({
        text,
        bold: options?.bold,
        color: options?.color ?? '1A2330',
        font: 'Calibri',
        size: 22,
      }),
    ],
  });
}

export async function exportWordSummary(bundle: AuditBundle): Promise<Blob> {
  const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
  const history = (await listCentreHistory(bundle.audit.centreName)).filter(
    (point) => point.score.scoreState !== 'unscored',
  );
  const logo = await loadLogo();

  const barCanvas = drawBarChart(
    'Overall audit results',
    history.map((point) => ({
      label: point.audit.auditDate.slice(0, 4),
      value: point.score.percent,
    })),
  );
  const lineCanvas = drawLineChart(
    'Section A to I percentage scores',
    history.map((point) => point.audit.auditDate.slice(0, 4)),
    CHECKLIST_SECTIONS.map((section, index) => ({
      label: `${section.id}`,
      colour: SECTION_LINE_COLOURS[index] ?? '#1B2A3A',
      values: history.map((point) => {
        const sectionScore = point.score.sections.find((entry) => entry.sectionId === section.id);
        if (!sectionScore) return 0;
        return Math.round((sectionScore.weightedScore / sectionScore.maxScore) * 1000) / 10;
      }),
    })),
  );
  const barPng = await canvasToPngBytes(barCanvas);
  const linePng = await canvasToPngBytes(lineCanvas);

  const children: Paragraph[] = [];

  if (logo) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [
          new ImageRun({
            type: 'png',
            data: logo,
            transformation: { width: 280, height: 58 },
          }),
        ],
      }),
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 80 },
      children: [new TextRun({ text: 'ANNUAL AUDIT REPORT', bold: true, color: NAVY, font: 'Calibri', size: 48 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [new TextRun({ text: 'EXECUTIVE SUMMARY', bold: true, color: MAROON, font: 'Calibri', size: 32 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 280, after: 80 },
      children: [new TextRun({ text: bundle.audit.centreName, bold: true, font: 'Calibri', size: 28 })],
    }),
    body(`Audit date: ${isoToDisplay(bundle.audit.auditDate)}`),
    body(`Document number: ${bundle.audit.documentNumber}`),
    body(`Prepared for: ${bundle.audit.preparedFor || 'Centre management'}`),
    body(`Prepared by: ${bundle.audit.auditorName || 'The Work Expert Technical Team'}`),
    heading('Annual TWE accreditation'),
    body(
      'The Rehabilitation and Functional Assessment (RFA) Test aims at providing an objective standardised test outcome to determine the physical and functional work ability and capacity of the employee to perform his or her work safely without the risk of premature fatigue.',
    ),
    body(
      'To ensure consistency in measurement and a fair objective test outcome, as well as safety during the assessment, a Quality Control and Assurance Manual and a set of Standard Operating Procedures were developed and implemented at all RFA Test Centres.',
    ),
    body(
      'In order for an RFA Centre to be TWE accredited an outcome of at least 80% must be achieved. Based on the outcome of the audit, additional intervention is provided to address areas of concern.',
      { bold: true },
    ),
    body(
      score.scoreState === 'unscored'
        ? 'This audit is not yet scored. Checklist items still need a risk control and penalty before a compliance score can be reported.'
        : `This audit scored ${scoreHeadline(score)}. ${
            score.scoreState === 'provisional'
              ? 'This is a provisional score because not all 68 items have been reviewed.'
              : score.passed
                ? 'The Centre meets the 80% accreditation requirement.'
                : 'The Centre is below the 80% accreditation requirement.'
          } ${accreditationLabel(score)}. ${score.followUpLabel}.`,
    ),
    heading('Audit outcome trends'),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new ImageRun({
          type: 'png',
          data: barPng,
          transformation: { width: 540, height: 270 },
        }),
      ],
    }),
    heading('Performance per audit aspect'),
    new Paragraph({
      spacing: { after: 200 },
      children: [
        new ImageRun({
          type: 'png',
          data: linePng,
          transformation: { width: 540, height: 292 },
        }),
      ],
    }),
    heading('Findings by section'),
  );

  for (const section of CHECKLIST_SECTIONS) {
    const sectionScore = score.sections.find((entry) => entry.sectionId === section.id)!;
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 80 },
        children: [
          new TextRun({
            text: `${section.id}. ${section.name} (${sectionScore.weightedScore}/${sectionScore.maxScore})`,
            bold: true,
            color: TEAL,
            font: 'Calibri',
            size: 26,
          }),
        ],
      }),
    );
    const findings = bundle.responses
      .filter((response) => section.itemNumbers.includes(response.itemNumber) && isFlagged(response))
      .sort((a, b) => a.itemNumber - b.itemNumber);
    if (!findings.length) {
      children.push(body('No flagged findings were recorded for this section.'));
      continue;
    }
    for (const finding of findings) {
      const item = ITEM_BY_NUMBER[finding.itemNumber];
      children.push(
        body(`Item ${finding.itemNumber}: ${item.title}`, { bold: true }),
        body(`Rating: ${finding.riskControl || 'Not rated'} · ${finding.penalty || 'No penalty'}`),
        body(finding.details || 'No details recorded.'),
        body(`Recommendation: ${finding.recommendation || 'Practice to continue.'}`),
      );
    }
  }

  children.push(heading('Documentation audit summary'));
  if (!bundle.documentationItems.length) {
    children.push(body('No documentation audit records were captured.'));
  } else {
    for (const item of bundle.documentationItems) {
      const attachments = bundle.docAttachments.filter((entry) => entry.documentationItemId === item.id);
      children.push(
        body(
          `${item.title}: last date ${item.lastDate ? isoToDisplay(item.lastDate) : 'not recorded'}; next due ${
            item.nextDueDate ? isoToDisplay(item.nextDueDate) : 'not recorded'
          }. ${item.notes} ${attachments.length ? `${attachments.length} supporting document(s) attached.` : ''}`.trim(),
        ),
      );
    }
  }

  children.push(heading('Quality review summary'));
  if (!bundle.qrReview) {
    children.push(body('No quality review was captured for this audit.'));
  } else {
    children.push(
      body(`RFA date range: ${bundle.qrReview.dateRange || 'Not recorded'}`),
      body(`Quality review total score: ${qrTotalScore(bundle.qrReview)}%`, { bold: true }),
    );
    for (const category of QR_CATEGORIES) {
      const result = bundle.qrReview.categories[category.id];
      children.push(
        body(
          `${category.label}: ${result.requiringAttention} of ${result.casesReviewed} cases require attention (${qrCompliance(result)}% compliance). ${result.comments}`.trim(),
        ),
      );
    }
  }

  const due = bundle.followUp?.actionPlanDueDate;
  const interval = followUpIntervalMonths(score.percent);
  children.push(
    heading('Action plan and follow-up'),
    body(
      `An action plan should be forwarded to the RFA Technical Team by ${
        due ? isoToDisplay(due) : 'the agreed due date'
      }. Once this has been received the Centre will be issued with their audit compliance certificate.`,
    ),
    body(
      score.percent < 80
        ? 'Follow-up check-ins once every two months are then required after the action plan has been received.'
        : score.percent < 90
          ? 'Follow-up check-ins once every three months are then required after the action plan has been received.'
          : 'The Centre remains on the standard annual audit cycle.',
    ),
  );
  if (bundle.followUp?.meetings.length) {
    children.push(
      body(
        `Scheduled follow-up meetings: ${bundle.followUp.meetings
          .map((meeting) => isoToDisplay(meeting.date))
          .join(', ')}. Interval: every ${interval} month${interval === 1 ? '' : 's'}.`,
      ),
    );
  }

  const signOff = (bundle.audit.signOffNames || 'Tamryn Idsardi, Daleen Schoombee')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  children.push(
    heading('TWE sign-off'),
    body('Please do not hesitate to contact us should any queries arise with regards to this audit report.'),
    body('Regards,'),
  );
  for (const name of signOff) {
    children.push(body(name, { bold: true }), body('TWE Technical Team'));
  }

  const document = new Document({
    creator: 'The Work Expert',
    title: `${bundle.audit.centreName} executive summary`,
    description: 'Editable executive summary export from the TWE Audit App',
    sections: [{ children }],
  });

  return Packer.toBlob(document);
}

export function wordFilename(bundle: AuditBundle): string {
  const centre = bundle.audit.centreName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  const date = isoToDisplay(bundle.audit.auditDate).replace(/\//g, '-');
  return `${centre || 'RFA-Centre'}-Audit-Report-Summary-${date || 'undated'}.docx`;
}
