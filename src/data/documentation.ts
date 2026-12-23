import type { DocumentationCategory } from '../types';

export interface DocumentationTemplate {
  key: string;
  category: DocumentationCategory;
  title: string;
  relatedItemNumbers: number[];
}

export const DOCUMENTATION_TEMPLATES: DocumentationTemplate[] = [
  {
    key: 'scale-calibration',
    category: 'calibration',
    title: 'Scale calibration certificate',
    relatedItemNumbers: [30],
  },
  {
    key: 'hr-monitors',
    category: 'calibration',
    title: 'Heart rate monitor checks and service',
    relatedItemNumbers: [30],
  },
  {
    key: 'thermometer-calibration',
    category: 'calibration',
    title: 'Thermometer calibration',
    relatedItemNumbers: [30],
  },
  {
    key: 'treadmill-service',
    category: 'calibration',
    title: 'Treadmill annual service',
    relatedItemNumbers: [30],
  },
  {
    key: 'fire-extinguisher',
    category: 'calibration',
    title: 'Fire extinguisher annual and monthly inspections',
    relatedItemNumbers: [16],
  },
  {
    key: 'hpcsa',
    category: 'qualification',
    title: 'HPCSA registration and therapist qualifications',
    relatedItemNumbers: [19],
  },
  {
    key: 'operator-assessment',
    category: 'qualification',
    title: 'Annual RFA operator assessments',
    relatedItemNumbers: [20],
  },
  {
    key: 'first-aid',
    category: 'qualification',
    title: 'First aid certificates',
    relatedItemNumbers: [23],
  },
  {
    key: 'fire-training',
    category: 'qualification',
    title: 'Fire prevention and preparedness training',
    relatedItemNumbers: [22],
  },
  {
    key: 'cpd',
    category: 'qualification',
    title: 'In-service training and CPD attendance',
    relatedItemNumbers: [24],
  },
  {
    key: 'rfasop-review',
    category: 'sop',
    title: 'RFA SOP review dates',
    relatedItemNumbers: [49],
  },
  {
    key: 'emergency-plan',
    category: 'sop',
    title: 'Emergency response procedure review',
    relatedItemNumbers: [5],
  },
  {
    key: 'hygiene-procedure',
    category: 'sop',
    title: 'Hygiene procedure review',
    relatedItemNumbers: [31],
  },
  {
    key: 'cops',
    category: 'sop',
    title: 'Codes of practice and company procedures',
    relatedItemNumbers: [55, 56],
  },
  {
    key: 'biological-monitoring',
    category: 'other',
    title: 'Biological monitoring records',
    relatedItemNumbers: [35],
  },
  {
    key: 'stock-control',
    category: 'other',
    title: 'Stock control and asset register',
    relatedItemNumbers: [52],
  },
];
