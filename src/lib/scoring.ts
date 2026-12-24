import {
  ACCREDITATION_PASS_MARK,
  CHECKLIST_ITEMS,
  CHECKLIST_SECTIONS,
  MAX_OVERALL_SCORE,
  type Penalty,
  type RiskControl,
  type SectionId,
} from '../data/checklist';
import type { AuditMeta, ItemResponse, PhotoRecord } from '../types';

export type ScoreState = 'unscored' | 'provisional' | 'final';

export interface SectionScore {
  sectionId: SectionId;
  name: string;
  weight: number;
  itemsTotal: number;
  itemsCompleted: number;
  flaggedCount: number;
  photoCount: number;
  autoDeduction: number;
  deduction: number;
  deductionOverridden: boolean;
  rawScore: number;
  weightedScore: number;
  maxScore: number;
}

export interface AuditScore {
  sections: SectionScore[];
  overall: number;
  max: number;
  percent: number;
  passed: boolean;
  followUpLabel: string;
  itemsCompleted: number;
  itemsTotal: number;
  unanswered: number[];
  completionPercent: number;
  scoreState: ScoreState;
}

export function penaltyDeduction(penalty: Penalty | ''): number {
  if (penalty === '-1') return 1;
  if (penalty === '-2') return 2;
  return 0;
}

export function isItemAnswered(response: ItemResponse | undefined): boolean {
  return Boolean(response?.riskControl && response?.penalty);
}

export function isFlagged(response: ItemResponse | undefined): boolean {
  if (!response) return false;
  const risk = response.riskControl;
  const penalty = response.penalty;
  const risky: RiskControl[] = ['M', 'H', 'RL', 'RM', 'RH'];
  const serious: Penalty[] = [
    'Important note',
    'Action required',
    'Urgent attention required',
    '-1',
    '-2',
  ];
  return risky.includes(risk as RiskControl) || serious.includes(penalty as Penalty);
}

export function isPriorSubstandard(response: ItemResponse | undefined): boolean {
  if (!response) return false;
  const risk = response.riskControl;
  const penalty = response.penalty;
  const risky: RiskControl[] = ['M', 'H', 'RM', 'RH'];
  const serious: Penalty[] = ['-1', '-2', 'Action required', 'Urgent attention required'];
  return risky.includes(risk as RiskControl) || serious.includes(penalty as Penalty);
}

export function followUpCadence(percent: number): string {
  if (percent < 80) return 'Follow-up every 2 months';
  if (percent < 90) return 'Follow-up every 3 months';
  return 'Standard annual cycle';
}

export function scoreAudit(
  audit: AuditMeta,
  responses: ItemResponse[],
  photos: PhotoRecord[],
): AuditScore {
  const byItem = new Map(responses.map((r) => [r.itemNumber, r]));
  const photosByItem = new Map<number, number>();
  for (const photo of photos) {
    photosByItem.set(photo.itemNumber, (photosByItem.get(photo.itemNumber) ?? 0) + 1);
  }

  let provisionalEarned = 0;
  let provisionalMax = 0;

  const sections: SectionScore[] = CHECKLIST_SECTIONS.map((section) => {
    let autoDeduction = 0;
    let itemsCompleted = 0;
    let flaggedCount = 0;
    let photoCount = 0;
    for (const itemNumber of section.itemNumbers) {
      const response = byItem.get(itemNumber);
      if (isItemAnswered(response)) {
        itemsCompleted += 1;
        if (response && response.penalty !== 'N/A') {
          const itemPossible = 2 * section.weight;
          const itemDeducted = penaltyDeduction(response.penalty) * section.weight;
          provisionalMax += itemPossible;
          provisionalEarned += Math.max(0, itemPossible - itemDeducted);
        }
      }
      if (isFlagged(response)) flaggedCount += 1;
      photoCount += photosByItem.get(itemNumber) ?? 0;
      autoDeduction += penaltyDeduction(response?.penalty ?? '');
    }
    autoDeduction = Math.min(10, Math.max(0, autoDeduction));
    const override = audit.sectionDeductionOverrides[section.id];
    const deductionOverridden = typeof override === 'number';
    const deduction = deductionOverridden
      ? Math.min(10, Math.max(0, override))
      : autoDeduction;
    const rawScore = 10 - deduction;
    return {
      sectionId: section.id,
      name: section.name,
      weight: section.weight,
      itemsTotal: section.itemNumbers.length,
      itemsCompleted,
      flaggedCount,
      photoCount,
      autoDeduction,
      deduction,
      deductionOverridden,
      rawScore,
      weightedScore: rawScore * section.weight,
      maxScore: section.maxScore,
    };
  });

  const finalOverall = sections.reduce((sum, section) => sum + section.weightedScore, 0);
  const unanswered = CHECKLIST_ITEMS.filter(
    (item) => !isItemAnswered(byItem.get(item.number)),
  ).map((item) => item.number);
  const itemsCompleted = CHECKLIST_ITEMS.length - unanswered.length;
  const scoreState: ScoreState =
    itemsCompleted === 0 ? 'unscored' : itemsCompleted < CHECKLIST_ITEMS.length ? 'provisional' : 'final';

  const overall = scoreState === 'provisional' ? provisionalEarned : finalOverall;
  const max = scoreState === 'provisional' ? provisionalMax : MAX_OVERALL_SCORE;
  const percent =
    scoreState === 'unscored'
      ? 0
      : max > 0
        ? Math.round((overall / max) * 1000) / 10
        : 100;

  const followUpLabel =
    scoreState === 'unscored'
      ? 'Score available after the first item is reviewed'
      : scoreState === 'provisional'
        ? 'Final cadence calculated once all 68 items are reviewed'
        : followUpCadence(percent);

  return {
    sections,
    overall,
    max,
    percent,
    passed: scoreState === 'final' && percent >= ACCREDITATION_PASS_MARK,
    followUpLabel,
    itemsCompleted,
    itemsTotal: CHECKLIST_ITEMS.length,
    unanswered,
    completionPercent: Math.round((itemsCompleted / CHECKLIST_ITEMS.length) * 100),
    scoreState,
  };
}

export function scoreHeadline(score: AuditScore): string {
  if (score.scoreState === 'unscored') return 'Not yet scored';
  if (score.scoreState === 'provisional') {
    if (score.max === 0) {
      return `Provisional: N/A · ${score.itemsCompleted} of ${score.itemsTotal} items reviewed`;
    }
    return `Provisional: ${score.overall}/${score.max} (${score.percent}%) · ${score.itemsCompleted} of ${score.itemsTotal} items reviewed`;
  }
  return `${score.overall}/${score.max} (${Math.round((score.overall / score.max) * 100)}%)`;
}

export function accreditationLabel(score: AuditScore): string {
  if (score.scoreState === 'unscored') return 'Not yet scored';
  if (score.scoreState === 'provisional') return 'Provisional score';
  return score.passed ? 'Accredited / Pass' : 'Fail';
}

export function riskTone(risk: RiskControl | ''): string {
  if (risk === 'L' || risk === 'RL') return 'bg-risk-l text-white';
  if (risk === 'M' || risk === 'RM') return 'bg-risk-m text-ink';
  if (risk === 'H' || risk === 'RH') return 'bg-risk-h text-white';
  return 'bg-white text-ink border border-line';
}

export function penaltyTone(penalty: Penalty | '', selected: boolean): string {
  if (!selected) return 'border border-line bg-slate-bg';
  if (penalty === '-2' || penalty === 'Urgent attention required') return 'bg-risk-h text-white';
  if (penalty === '-1' || penalty === 'Action required') return 'bg-risk-m text-ink';
  if (penalty === 'N/A') return 'bg-risk-l text-white';
  return 'bg-navy text-white';
}
