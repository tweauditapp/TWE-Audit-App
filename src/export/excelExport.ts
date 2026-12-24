import ExcelJS from 'exceljs';
import {
  CHECKLIST_ITEMS,
  CHECKLIST_SECTIONS,
  ITEM_BY_NUMBER,
  PENALTIES,
  RISK_CONTROLS,
} from '../data/checklist';
import { QR_CATEGORIES, qrSummaryForItem } from '../data/qr';
import { isoToDisplay, yearOf } from '../lib/dates';
import { scoreAudit } from '../lib/scoring';
import type { AuditBundle, ItemResponse } from '../types';

const NAVY = 'FF1B2A3A';
const MAROON = 'FF761512';
const TEAL = 'FF1F6F6A';
const YELLOW = 'FFFFF2CC';
const GREY = 'FFE7E6E6';
const WHITE = 'FFFFFFFF';
const GREEN = 'FF00B050';
const AMBER = 'FFFFFF00';
const RED = 'FFFF0000';
const ORANGE = 'FFFFC000';
const LIGHT_TEAL = 'FFD6EBE9';

function riskFill(risk: string): string | undefined {
  if (risk === 'L') return GREEN;
  if (risk === 'M') return AMBER;
  if (risk === 'H') return RED;
  if (risk === 'RL' || risk === 'RM' || risk === 'RH') return ORANGE;
  return undefined;
}

function thinBorder(): Partial<ExcelJS.Borders> {
  const edge: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFB7C0C9' } };
  return { top: edge, left: edge, bottom: edge, right: edge };
}

async function loadLogoBuffer(): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch('/twe-logo.png');
    if (!response.ok) return null;
    return await response.arrayBuffer();
  } catch {
    return null;
  }
}

function responseMap(bundle: AuditBundle): Map<number, ItemResponse> {
  return new Map(bundle.responses.map((response) => [response.itemNumber, response]));
}

export async function buildAuditWorkbook(bundle: AuditBundle): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'The Work Expert';
  workbook.created = new Date();
  workbook.modified = new Date();

  const reportYear = yearOf(bundle.audit.auditDate) || '2027';
  const sheet = workbook.addWorksheet(`RFA Centre Audit Report ${reportYear}`, {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.6,
        bottom: 0.6,
        header: 0.25,
        footer: 0.25,
      },
    },
    views: [{ showGridLines: false }],
    headerFooter: {
      oddFooter: `&LThe Work Expert&C${bundle.audit.centreName}&RPage &P of &N`,
    },
  });

  sheet.columns = [
    { width: 8 },
    { width: 46 },
    { width: 16 },
    { width: 24 },
    { width: 62 },
    { width: 42 },
  ];

  const logo = await loadLogoBuffer();
  if (logo) {
    const imageId = workbook.addImage({
      buffer: logo,
      extension: 'png',
    });
    sheet.addImage(imageId, {
      tl: { col: 1, row: 0 },
      ext: { width: 320, height: 66 },
    });
  }

  sheet.getRow(1).height = 72;
  sheet.mergeCells('A2:F2');
  sheet.getCell('A2').value = 'External Audit Report';
  sheet.getCell('A2').font = { name: 'Calibri', size: 18, bold: true, color: { argb: NAVY } };

  const headerRows: Array<[string, string]> = [
    ['Document No.', bundle.audit.documentNumber],
    ['Audit Title', `${bundle.audit.auditType} Audit Report`],
    ['Client / Site', bundle.audit.centreName],
    ['Operational Audit Conducted On', isoToDisplay(bundle.audit.auditDate)],
    ['Prepared By', `The Work Expert Technical Team\n${bundle.audit.auditorName}`],
    ['Personnel', bundle.audit.personnelPresent],
  ];

  let row = 4;
  for (const [label, value] of headerRows) {
    sheet.mergeCells(`A${row}:B${row}`);
    sheet.getCell(`A${row}`).value = label;
    sheet.getCell(`A${row}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: NAVY } };
    sheet.mergeCells(`C${row}:F${row}`);
    sheet.getCell(`C${row}`).value = value;
    sheet.getCell(`C${row}`).font = { name: 'Arial', size: 10 };
    sheet.getCell(`C${row}`).alignment = { wrapText: true, vertical: 'middle' };
    sheet.getRow(row).height = label === 'Personnel' || label === 'Prepared By' ? 32 : 20;
    row += 1;
  }

  const score = scoreAudit(bundle.audit, bundle.responses, bundle.photos);
  sheet.mergeCells(`A${row}:B${row}`);
  sheet.getCell(`A${row}`).value = 'Operational Audit Score';
  sheet.getCell(`A${row}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: NAVY } };
  sheet.mergeCells(`C${row}:F${row}`);
  const headerScoreRow = row;
  row += 2;

  const byItem = responseMap(bundle);
  const sectionScoreCells: string[] = [];

  for (const section of CHECKLIST_SECTIONS) {
    sheet.mergeCells(`A${row}:F${row}`);
    const sectionHeader = sheet.getCell(`A${row}`);
    sectionHeader.value = `${section.id}. ${section.name}`;
    sectionHeader.font = { name: 'Calibri', size: 13, bold: true, color: { argb: WHITE } };
    sectionHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    sectionHeader.alignment = { vertical: 'middle' };
    sheet.getRow(row).height = 24;
    row += 1;

    const firstItemRow = row + 1;
    const headers = [
      'No.',
      'Items',
      'Effectiveness of Risk Control',
      'Penalty',
      'Details',
      'Recommendation(s)',
    ];
    headers.forEach((header, index) => {
      const cell = sheet.getCell(row, index + 1);
      cell.value = header;
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: WHITE } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
      cell.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
      cell.border = thinBorder();
    });
    sheet.getRow(row).height = 28;
    row += 1;

    for (const itemNumber of section.itemNumbers) {
      const item = ITEM_BY_NUMBER[itemNumber];
      const response = byItem.get(itemNumber);
      const itemText = [item.title, ...item.subItems, ...item.notes].join('\n');
      sheet.getCell(row, 1).value = item.number;
      sheet.getCell(row, 2).value = itemText;
      sheet.getCell(row, 3).value = response?.riskControl || '';
      sheet.getCell(row, 4).value = response?.penalty || '';
      const qrNote = qrSummaryForItem(bundle.qrReview, itemNumber);
      const docNote = bundle.documentationItems
        .filter((item) => item.relatedItemNumbers.includes(itemNumber))
        .map((item) => {
          const files = bundle.docAttachments
            .filter((attachment) => attachment.documentationItemId === item.id)
            .map((attachment) => attachment.filename);
          return `${item.title}: last ${item.lastDate ? isoToDisplay(item.lastDate) : 'not recorded'}; next due ${
            item.nextDueDate ? isoToDisplay(item.nextDueDate) : 'not recorded'
          }${files.length ? `; files ${files.join(', ')}` : ''}${item.notes ? `; ${item.notes}` : ''}`;
        })
        .join('\n');
      sheet.getCell(row, 5).value = [response?.details || '', qrNote, docNote].filter(Boolean).join('\n\n');
      sheet.getCell(row, 6).value = response?.recommendation || '';

      for (let col = 1; col <= 6; col += 1) {
        const cell = sheet.getCell(row, col);
        cell.font = { name: 'Arial', size: 9, bold: col === 1 };
        cell.alignment = {
          wrapText: true,
          vertical: 'top',
          horizontal: col === 1 || col === 3 || col === 4 ? 'center' : 'left',
        };
        cell.border = thinBorder();
      }
      sheet.getCell(row, 5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: YELLOW } };
      sheet.getCell(row, 6).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY } };

      const fill = riskFill(response?.riskControl ?? '');
      if (fill) {
        sheet.getCell(row, 3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
        sheet.getCell(row, 3).font = {
          name: 'Arial',
          size: 10,
          bold: true,
          color: { argb: response?.riskControl === 'M' ? 'FF1A2330' : WHITE },
        };
      }

      sheet.getCell(row, 3).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`"${RISK_CONTROLS.join(',')}"`],
      };
      sheet.getCell(row, 4).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`"${PENALTIES.join(',')}"`],
      };

      const lineCount = Math.max(2, itemText.split('\n').length, (response?.details ?? '').split('\n').length);
      sheet.getRow(row).height = Math.min(90, 18 + lineCount * 12);
      row += 1;
    }

    const lastItemRow = row - 1;
    const sectionScore = score.sections.find((entry) => entry.sectionId === section.id)!;
    const deductionFormula = `MIN(10,COUNTIF(D${firstItemRow}:D${lastItemRow},"-1")+2*COUNTIF(D${firstItemRow}:D${lastItemRow},"-2"))`;
    sheet.mergeCells(`A${row}:B${row}`);
    sheet.getCell(`A${row}`).value = sectionScore.deductionOverridden
      ? `Score: (10 - ${sectionScore.deduction}) x ${section.weight} =`
      : { formula: `"Score: (10 - "&${deductionFormula}&") x ${section.weight} ="` };
    sheet.getCell(`A${row}`).font = { name: 'Arial', size: 10, bold: true };
    sheet.getCell(`A${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_TEAL } };
    const scoreCell = sheet.getCell(`C${row}`);
    scoreCell.value = sectionScore.deductionOverridden
      ? sectionScore.weightedScore
      : { formula: `(10-${deductionFormula})*${section.weight}` };
    scoreCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: NAVY } };
    scoreCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LIGHT_TEAL } };
    scoreCell.alignment = { horizontal: 'center' };
    sectionScoreCells.push(`C${row}`);
    sheet.mergeCells(`D${row}:F${row}`);
    sheet.getCell(`D${row}`).value = sectionScore.deductionOverridden
      ? `Section deduction overridden to ${sectionScore.deduction}.`
      : { formula: `"Automatic deduction from -1 and -2 penalties: "&${deductionFormula}&"."` };
    sheet.getCell(`D${row}`).font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF5B6775' } };
    row += 1;

    sheet.mergeCells(`A${row}:F${row}`);
    sheet.getCell(`A${row}`).value =
      'Key: L = No or Minor Control Weaknesses (green); M = Some Control Weaknesses (yellow); H = Serious Control Weaknesses (red); R = Repeated finding (orange).';
    sheet.getCell(`A${row}`).font = { name: 'Arial', size: 8, italic: true, color: { argb: 'FF5B6775' } };
    row += 2;
  }

  const overallFormula = sectionScoreCells.join('+');
  sheet.mergeCells(`A${row}:B${row}`);
  sheet.getCell(`A${row}`).value = 'Operational Audit Score';
  sheet.getCell(`A${row}`).font = { name: 'Arial', size: 12, bold: true, color: { argb: WHITE } };
  sheet.getCell(`A${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MAROON } };
  sheet.getCell(`C${row}`).value = { formula: overallFormula };
  sheet.getCell(`C${row}`).font = { name: 'Arial', size: 14, bold: true, color: { argb: WHITE } };
  sheet.getCell(`C${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MAROON } };
  sheet.getCell(`D${row}`).value = '/ 140';
  sheet.getCell(`D${row}`).font = { name: 'Arial', size: 12, bold: true, color: { argb: WHITE } };
  sheet.getCell(`D${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MAROON } };
  sheet.getCell(`E${row}`).value = { formula: `C${row}/140` };
  sheet.getCell(`E${row}`).numFmt = '0%';
  sheet.getCell(`E${row}`).font = { name: 'Arial', size: 14, bold: true, color: { argb: WHITE } };
  sheet.getCell(`E${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MAROON } };
  sheet.getCell(`F${row}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MAROON } };
  const totalRow = row;

  // Completed audits show the template score. Incomplete audits are labelled provisional so
  // unreviewed items (which carry no penalty yet) are not mistaken for a final 100%.
  sheet.getCell(`C${headerScoreRow}`).value =
    score.scoreState === 'final'
      ? { formula: `C${totalRow}&"/140 ("&TEXT(E${totalRow},"0%")&")"` }
      : {
          formula: `C${totalRow}&"/140 ("&TEXT(E${totalRow},"0%")&") - PROVISIONAL: "&${score.itemsCompleted}&" of 68 items reviewed"`,
        };
  sheet.getCell(`C${headerScoreRow}`).font = { name: 'Arial', size: 12, bold: true, color: { argb: MAROON } };

  const photoSheet = workbook.addWorksheet('Photo Index', {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  photoSheet.columns = [
    { width: 12 },
    { width: 18 },
    { width: 42 },
    { width: 28 },
    { width: 50 },
  ];
  photoSheet.mergeCells('A1:E1');
  photoSheet.getCell('A1').value = 'Photo Index';
  photoSheet.getCell('A1').font = { name: 'Calibri', size: 16, bold: true, color: { argb: NAVY } };
  photoSheet.getCell('A2').value = 'Centre';
  photoSheet.getCell('B2').value = bundle.audit.centreName;
  photoSheet.getCell('A3').value = 'Audit date';
  photoSheet.getCell('B3').value = isoToDisplay(bundle.audit.auditDate);
  photoSheet.getCell('A4').value =
    'Keep these files with the Excel report. Filenames match the photo evidence pack.';

  const photoHeaders = ['Item No.', 'Filename', 'Section', 'Requirement', 'Caption'];
  photoHeaders.forEach((header, index) => {
    const cell = photoSheet.getCell(6, index + 1);
    cell.value = header;
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
  });

  const photos = [...bundle.photos].sort(
    (a, b) => a.itemNumber - b.itemNumber || a.filename.localeCompare(b.filename),
  );
  if (photos.length === 0) {
    photoSheet.getCell('A7').value = 'No photos were captured for this audit.';
  } else {
    photos.forEach((photo, index) => {
      const item = ITEM_BY_NUMBER[photo.itemNumber];
      const excelRow = 7 + index;
      photoSheet.getCell(excelRow, 1).value = photo.itemNumber;
      photoSheet.getCell(excelRow, 2).value = photo.filename;
      photoSheet.getCell(excelRow, 3).value = item
        ? `${item.sectionId}. ${CHECKLIST_SECTIONS.find((s) => s.id === item.sectionId)?.name ?? ''}`
        : '';
      photoSheet.getCell(excelRow, 4).value = item?.title ?? '';
      photoSheet.getCell(excelRow, 5).value = photo.caption;
    });
  }

  const qrSheet = workbook.addWorksheet('QR', {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  qrSheet.columns = [{ width: 46 }, { width: 26 }, { width: 18 }, { width: 34 }, { width: 18 }, { width: 42 }];
  qrSheet.getCell('A1').value = 'Quality Review Outcomes :';
  qrSheet.getCell('A1').font = { name: 'Calibri', size: 16, bold: true, color: { argb: NAVY } };
  qrSheet.getCell('C1').value = 'RFA Date Range';
  qrSheet.getCell('D1').value = bundle.qrReview?.dateRange || '';
  const qrHeaders = [
    'Aspect',
    'Requiring attention (n)',
    'Compliance (%)',
    'Number of assessments reviewed',
  ];
  qrHeaders.forEach((header, index) => {
    const cell = qrSheet.getCell(2, index + 1);
    cell.value = header;
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
  });
  QR_CATEGORIES.forEach((category, index) => {
    const result = bundle.qrReview?.categories[category.id];
    const excelRow = 3 + index;
    qrSheet.getCell(excelRow, 1).value = category.label;
    qrSheet.getCell(excelRow, 2).value = result?.requiringAttention ?? 0;
    qrSheet.getCell(excelRow, 3).value = { formula: `IF(D${excelRow}>0,(D${excelRow}-B${excelRow})/D${excelRow},0)` };
    qrSheet.getCell(excelRow, 3).numFmt = '0.0%';
    qrSheet.getCell(excelRow, 4).value = result?.casesReviewed ?? 50;
  });
  qrSheet.getCell('A9').value = 'Quality Review Outcomes :';
  qrSheet.getCell('B9').value = 'Total score:';
  qrSheet.getCell('C9').value = { formula: 'AVERAGE(C3:C8)' };
  qrSheet.getCell('C9').numFmt = '0.0%';
  qrSheet.getCell('A11').value = 'GENERAL FEEDBACK';
  qrSheet.getCell('A11').font = { name: 'Arial', size: 12, bold: true, color: { argb: NAVY } };
  qrSheet.getCell('A13').value = 'Data Capturing:';
  qrSheet.getCell('B13').value = bundle.qrReview?.categories.dataCapturing.comments || '';
  qrSheet.getCell('A23').value = 'Procedures (Including RFASOP003):';
  qrSheet.getCell('B23').value = [
    bundle.qrReview?.categories.procedures.comments,
    bundle.qrReview?.categories.rfasop003.comments,
  ]
    .filter(Boolean)
    .join(' ');
  qrSheet.getCell('A38').value = 'Selection of Test Elements:';
  qrSheet.getCell('B38').value = bundle.qrReview?.categories.selection.comments || '';
  qrSheet.getCell('A49').value = 'Interpretation of test outcomes:';
  qrSheet.getCell('B49').value = bundle.qrReview?.categories.interpretation.comments || '';
  qrSheet.getCell('A61').value = 'Time Trial:';
  qrSheet.getCell('B61').value = bundle.qrReview?.categories.timeTrial.comments || '';

  const docsSheet = workbook.addWorksheet('Documentation Audit');
  docsSheet.columns = [
    { width: 22 },
    { width: 42 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 36 },
    { width: 42 },
  ];
  docsSheet.getCell('A1').value = 'Documentation Audit';
  docsSheet.getCell('A1').font = { name: 'Calibri', size: 16, bold: true, color: { argb: NAVY } };
  docsSheet.getCell('A2').value = bundle.audit.centreName;
  docsSheet.getCell('A3').value = isoToDisplay(bundle.audit.auditDate);
  const docHeaders = ['Category', 'Record', 'Linked items', 'Last date', 'Next due', 'Notes', 'Attachments'];
  docHeaders.forEach((header, index) => {
    const cell = docsSheet.getCell(5, index + 1);
    cell.value = header;
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
  });
  bundle.documentationItems.forEach((item, index) => {
    const excelRow = 6 + index;
    const files = bundle.docAttachments
      .filter((attachment) => attachment.documentationItemId === item.id)
      .map((attachment) => attachment.filename);
    docsSheet.getCell(excelRow, 1).value = item.category;
    docsSheet.getCell(excelRow, 2).value = item.title;
    docsSheet.getCell(excelRow, 3).value = item.relatedItemNumbers.join(', ');
    docsSheet.getCell(excelRow, 4).value = item.lastDate ? isoToDisplay(item.lastDate) : '';
    docsSheet.getCell(excelRow, 5).value = item.nextDueDate ? isoToDisplay(item.nextDueDate) : '';
    docsSheet.getCell(excelRow, 6).value = item.notes;
    docsSheet.getCell(excelRow, 7).value = files.join(', ');
  });

  // Keep a compact item register so reviewers can confirm all 68 items exported.
  const register = workbook.addWorksheet('Item Register');
  register.columns = [{ width: 10 }, { width: 12 }, { width: 80 }];
  register.getCell('A1').value = 'No.';
  register.getCell('B1').value = 'Section';
  register.getCell('C1').value = 'Requirement';
  CHECKLIST_ITEMS.forEach((item, index) => {
    register.getCell(index + 2, 1).value = item.number;
    register.getCell(index + 2, 2).value = item.sectionId;
    register.getCell(index + 2, 3).value = item.title;
  });

  return workbook;
}

export async function exportAuditExcel(bundle: AuditBundle): Promise<Blob> {
  const workbook = await buildAuditWorkbook(bundle);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function excelFilename(bundle: AuditBundle): string {
  const centre = bundle.audit.centreName.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
  const date = isoToDisplay(bundle.audit.auditDate).replace(/\//g, '-');
  return `${centre || 'RFA-Centre'}-Audit-Report-${date || 'undated'}.xlsx`;
}
