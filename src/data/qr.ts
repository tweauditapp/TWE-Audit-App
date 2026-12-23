import type { QrCategoryId, QrCategoryResult, QrReview } from '../types';

export interface QrCategoryDef {
  id: QrCategoryId;
  label: string;
  linkedItems: number[];
  colour: string;
}

export const QR_CATEGORIES: QrCategoryDef[] = [
  { id: 'dataCapturing', label: 'Data Capturing', linkedItems: [47], colour: '#00B0F0' },
  { id: 'procedures', label: 'Procedures', linkedItems: [49], colour: '#FFC000' },
  { id: 'rfasop003', label: 'RFA SOP 003', linkedItems: [49], colour: '#FF0000' },
  { id: 'selection', label: 'Selection of test elements', linkedItems: [44], colour: '#FFFF00' },
  {
    id: 'interpretation',
    label: 'Interpretation of test outcomes and reporting',
    linkedItems: [54],
    colour: '#00B050',
  },
  { id: 'timeTrial', label: 'Time Trial', linkedItems: [46], colour: '#1B2A3A' },
];

export const QR_LINKED_ITEMS = [44, 47, 49, 54];

export function emptyQrCategory(casesReviewed = 50): QrCategoryResult {
  return { requiringAttention: 0, casesReviewed, comments: '' };
}

export function emptyQrReview(auditId: string): QrReview {
  return {
    auditId,
    dateRange: '',
    categories: {
      dataCapturing: emptyQrCategory(),
      procedures: emptyQrCategory(),
      rfasop003: emptyQrCategory(),
      selection: emptyQrCategory(),
      interpretation: emptyQrCategory(),
      timeTrial: emptyQrCategory(),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function qrCompliance(result: QrCategoryResult): number {
  if (!result.casesReviewed) return 0;
  const compliant = Math.max(0, result.casesReviewed - result.requiringAttention);
  return Math.round((compliant / result.casesReviewed) * 1000) / 10;
}

export function qrTotalScore(review: QrReview): number {
  const scores = QR_CATEGORIES.map((category) => qrCompliance(review.categories[category.id]));
  if (!scores.length) return 0;
  return Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 10) / 10;
}

export function looksLikeQrDetails(details: string): boolean {
  const value = details.trim();
  if (!value) return true;
  if (value.startsWith('No limitations noted')) return true;
  if (value.startsWith('As per the most recent quality review')) return true;
  if (value.includes('Please refer to the quality review')) return true;
  return QR_CATEGORIES.some((category) => value.startsWith(`${category.label}:`));
}

export function shouldReplaceDetailsWithQr(
  details: string,
  detailsFromQr = false,
): boolean {
  return detailsFromQr || looksLikeQrDetails(details);
}

export function qrSummaryForItem(review: QrReview | null, itemNumber: number): string {
  if (!review) return '';
  const linked = QR_CATEGORIES.filter((category) => category.linkedItems.includes(itemNumber));
  if (!linked.length) return '';
  return linked
    .map((category) => {
      const result = review.categories[category.id];
      return `${category.label}: ${result.requiringAttention} of ${result.casesReviewed} cases require attention (${qrCompliance(result)}% compliance).${
        result.comments ? ` ${result.comments}` : ''
      }`;
    })
    .join(' ');
}
