import { CHECKLIST_ITEMS, ITEM_BY_NUMBER, type Penalty, type RiskControl } from './checklist';
import { DOCUMENTATION_TEMPLATES } from './documentation';
import { emptyQrReview } from './qr';
import { addMonthsIso, newId, nowIso } from '../lib/dates';
import { buildFollowUpSchedule, followUpIntervalMonths } from '../lib/followUp';
import { scoreAudit } from '../lib/scoring';
import type {
  AuditBundle,
  AuditMeta,
  DocumentationItem,
  ItemResponse,
  PhotoRecord,
  QrReview,
} from '../types';
import { responseId } from '../types';

interface DemoFinding {
  item: number;
  risk: RiskControl;
  penalty: Penalty;
  details: string;
  recommendation: string;
}

const SAMPLE_FINDINGS: DemoFinding[] = [
  {
    item: 1,
    risk: 'RM',
    penalty: 'To Note',
    details:
      'The Centre is neat and generally professional. Some paintwork is required in the test areas. No signage indicating the location of the RFA Centre is visible in the parking area.',
    recommendation:
      'It remains the recommendation of the technical team that signage indicating the location of the RFA Centre should be mounted outside the Centre.',
  },
  {
    item: 2,
    risk: 'L',
    penalty: 'To Note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 4,
    risk: 'RM',
    penalty: 'Action required',
    details:
      'A portable electrical register is available and includes some electrical equipment. Tablets and laundry equipment are not listed. Monthly checks are now performed.',
    recommendation:
      'All electrical items should be included on the register. A key indicating monthly checks is recommended.',
  },
  {
    item: 5,
    risk: 'RM',
    penalty: 'Action required',
    details:
      'The Emergency Preparedness and Response Plan is available. The procedure still refers to the Emergency Controller but does not specify who holds this responsibility.',
    recommendation:
      'The role of emergency controller should be specifically allocated in the procedure.',
  },
  {
    item: 7,
    risk: 'RM',
    penalty: 'Action required',
    details:
      'Two lights still need attention: one in the gym area and one in the FWC test area. Poor lighting increases the risk of trip and fall incidents.',
    recommendation:
      'Lighting concerns should be attended to as they arise so that the risk of incidents is managed quickly.',
  },
  {
    item: 8,
    risk: 'RH',
    penalty: 'Action required',
    details:
      'Test administrators wear hard hats and gloves when required, but not all staff wear the required safety shoes when assessing clients in FWC.',
    recommendation:
      'As per the quality assurance manual, all staff are required to have access to safety shoes, hard hats and gloves and wear these when appropriate.',
  },
  {
    item: 9,
    risk: 'RM',
    penalty: 'Action required',
    details:
      'The safety notice board includes the floor plan, emergency contacts, safety representative and first aider. No emergency fire procedure is available on the board.',
    recommendation:
      'The emergency fire procedure should be available on the notice board. A You are here indicator should be included on the floorplan.',
  },
  {
    item: 10,
    risk: 'RH',
    penalty: 'Urgent attention required',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 12,
    risk: 'RH',
    penalty: 'Urgent attention required',
    details:
      'A Safe Operating Procedure for reporting an incident is available, but it still appears generic. There is currently no document available to report incidents or accidents at the time they occur.',
    recommendation:
      'A document for reporting an accident or incident should be completed at the time of the event. Refer to the quality assurance manual for an example.',
  },
  {
    item: 14,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Most daily and monthly FWC checklists are completed. On the day of the audit the daily checklist had not been completed, and the impact section was incomplete on several occasions.',
    recommendation:
      'All daily and monthly FWC checks must be performed to ensure equipment is safe to use.',
  },
  {
    item: 17,
    risk: 'M',
    penalty: 'Reminder for next audit',
    details:
      'A fire drill attendance register is available, but the specific date of the drills is not indicated.',
    recommendation:
      'Please refer to the quality assurance manual for an example of fire drill documentation.',
  },
  {
    item: 18,
    risk: 'RM',
    penalty: 'Important note',
    details:
      'All staff were neatly dressed in uniforms, but most were not wearing name badges.',
    recommendation:
      'Some form of identification, either a name badge or embroidery on uniforms, is recommended.',
  },
  {
    item: 20,
    risk: 'H',
    penalty: 'Action required',
    details:
      'No proof of completed annual operator assessments was available on the day of the audit.',
    recommendation:
      'All formally trained RFA operators should complete a re-assessment annually and this should receive attention as soon as reasonably possible.',
  },
  {
    item: 21,
    risk: 'L',
    penalty: 'To Note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 24,
    risk: 'L',
    penalty: 'To Note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 25,
    risk: 'RM',
    penalty: 'Important note',
    details:
      'A reception area and therapist office are available. The kettle was still located on the floor in the gym area.',
    recommendation:
      'The kettle should be placed in a more appropriate area where there is decreased risk of injury.',
  },
  {
    item: 27,
    risk: 'M',
    penalty: 'Important note',
    details:
      'KRAs are available. Some are undated, and RFA specific tasks are not clearly stipulated.',
    recommendation:
      'All documents should be dated when signed. RFA specific tasks should be included in the KRAs.',
  },
  {
    item: 28,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 29,
    risk: 'M',
    penalty: 'Important note',
    details:
      'Staff present with a pleasant demeanour. A customer satisfaction survey is completed after assessment. No sealed compliments or complaints box is available.',
    recommendation:
      'Clients should be able to submit satisfaction surveys anonymously.',
  },
  {
    item: 30,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Scale calibration proof is available, but the scale needed to be switched on again after each client. Heart rate monitor checks appeared to have been completed ahead of the audit date.',
    recommendation:
      'Investigate the scale function. Daily checks must be performed on the day, not completed as a paper exercise.',
  },
  {
    item: 31,
    risk: 'RH',
    penalty: '-1',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 32,
    risk: 'H',
    penalty: 'Reminder for next audit',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 33,
    risk: 'RM',
    penalty: 'Action required',
    details:
      'PWC and FWC test elements require attention. Refer to the sample findings for missing bolts, incomplete checklists and equipment condition.',
    recommendation:
      'Please refer to the full quality assurance requirements for test element condition and checks.',
  },
  {
    item: 34,
    risk: 'RM',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 35,
    risk: 'RH',
    penalty: '-1',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 36,
    risk: 'L',
    penalty: 'N/A',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 37,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Basic abilities screening for high risk clients is not consistently implemented.',
    recommendation:
      'As per RFASOP030 the basic abilities screening should be performed with high risk clients.',
  },
  {
    item: 38,
    risk: 'RH',
    penalty: 'Action required',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 39,
    risk: 'RH',
    penalty: 'Important note',
    details:
      'The method of taking waist measurements requires attention to ensure accuracy.',
    recommendation:
      'Waist measurements should follow the documented RFA method.',
  },
  {
    item: 40,
    risk: 'M',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 42,
    risk: 'H',
    penalty: 'Action required',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 43,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 44,
    risk: 'H',
    penalty: '-1',
    details:
      'The performance of PWC and FWC test elements requires attention. Please refer to the quality review for details.',
    recommendation:
      'Practice to continue. Adequate demonstration should be provided before clients start each assessment.',
  },
  {
    item: 45,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 46,
    risk: 'RH',
    penalty: 'Action required',
    details:
      'Turnaround time for assessments and reports should be reviewed against the 480 minute benchmark.',
    recommendation:
      'Practice to continue. The optimal turn around time would be for all assessments and reports to be completed within 480 minutes and this therefore remains the benchmark towards which all therapists should work.',
  },
  {
    item: 47,
    risk: 'RM',
    penalty: 'Important note',
    details:
      'Data capturing requires attention. Please refer to the quality review for details.',
    recommendation:
      "Practice to continue. Accurate data capturing is essential in ensuring that all aspects are considered when making recommendations regarding a client's capacity to work.",
  },
  {
    item: 49,
    risk: 'RH',
    penalty: '-2',
    details:
      'The following RFA specific procedures require attention: RFASOP003, RFASOP006, RFASOP008, RFASOP014, RFASOP024 and RFASOP025.',
    recommendation:
      'Procedures are in place to provide guidance on the consistent management of client test results. It is therefore strongly recommended these be applied consistently.',
  },
  {
    item: 51,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Not all questions on the informed consent and medical declaration were completed.',
    recommendation:
      'All questions included in the informed consent and medical declaration should be completed.',
  },
  {
    item: 52,
    risk: 'M',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 53,
    risk: 'RM',
    penalty: 'Urgent attention required',
    details:
      'The job risk profile library currently available is outdated, with a high risk of inaccurate analyses being used to determine fitness to work.',
    recommendation:
      'In order for accurate assessments to take place it is essential that the occupations used to determine capacity to work are accurate and correctly reflect the requirements of the job.',
  },
  {
    item: 54,
    risk: 'RH',
    penalty: '-1',
    details:
      'The inclusion of all appropriate information in RFA reports requires attention. Please refer to the quality review.',
    recommendation:
      "All necessary information related to a client's capacity to work should be included in the report.",
  },
  {
    item: 55,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 56,
    risk: 'H',
    penalty: 'Action required',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 57,
    risk: 'RH',
    penalty: '-2',
    details:
      'Confidentiality agreements should be signed by all staff working with RFA client data, including locums.',
    recommendation:
      'Practice to continue. In the event that locums assist in the Centre they should also sign the confidentiality before commencing work at the Centre.',
  },
  {
    item: 61,
    risk: 'RM',
    penalty: 'Action required',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 62,
    risk: 'H',
    penalty: 'Important note',
    details:
      'The compliance undertaking is not consistently implemented with vocational rehabilitation clients.',
    recommendation:
      'The available compliance undertaking should be implemented with all clients.',
  },
  {
    item: 63,
    risk: 'H',
    penalty: 'Important note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 64,
    risk: 'RH',
    penalty: '-1',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 65,
    risk: 'RH',
    penalty: '-1',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 66,
    risk: 'L',
    penalty: 'To Note',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
  {
    item: 67,
    risk: 'RM',
    penalty: '-1',
    details:
      'Audit documentation was submitted. Going forward, documentation should be available 1 week prior to the scheduled audit date.',
    recommendation:
      'As per RFASOP022 audit documentation should be available 1 week prior to the scheduled audit date.',
  },
  {
    item: 68,
    risk: 'H',
    penalty: 'Reminder for next audit',
    details:
      'Finding recorded in the April 2026 audit report. See the centre report for details.',
    recommendation: '',
  },
];

const PRIOR_FINDINGS: DemoFinding[] = [
  {
    item: 1,
    risk: 'M',
    penalty: 'To Note',
    details: 'Paintwork in the test areas was already showing wear. No external RFA signage was visible from the parking area.',
    recommendation: 'Include building maintenance in the annual budget and mount centre signage outside.',
  },
  {
    item: 4,
    risk: 'M',
    penalty: 'Action required',
    details: 'The portable electrical register was incomplete. Tablets and laundry equipment were not listed.',
    recommendation: 'List every electrical item and record the monthly check on the register.',
  },
  {
    item: 5,
    risk: 'M',
    penalty: 'Action required',
    details: 'The emergency plan referred to an Emergency Controller without naming the responsible person.',
    recommendation: 'Allocate the emergency controller role in the procedure.',
  },
  {
    item: 7,
    risk: 'M',
    penalty: '-1',
    details: 'Lighting in the gym and FWC test area was poor and increased the risk of trips and falls.',
    recommendation: 'Repair failed lights as soon as they are reported.',
  },
  {
    item: 8,
    risk: 'H',
    penalty: '-1',
    details: 'Not all staff wore safety shoes when assessing clients in FWC.',
    recommendation: 'All staff must have access to safety shoes, hard hats and gloves and wear them when appropriate.',
  },
  {
    item: 9,
    risk: 'M',
    penalty: '-1',
    details: 'The safety notice board had no emergency fire procedure and no You are here indicator.',
    recommendation: 'Place the emergency fire procedure on the notice board and mark the current location on the floorplan.',
  },
  {
    item: 12,
    risk: 'H',
    penalty: '-1',
    details: 'No incident or accident form was available to complete at the time an event occurs.',
    recommendation: 'Introduce an incident form based on the quality assurance manual example.',
  },
  {
    item: 14,
    risk: 'H',
    penalty: '-1',
    details: 'Daily FWC checklists were incomplete on several days before the unannounced audit.',
    recommendation: 'Complete all daily and monthly FWC checks before equipment is used.',
  },
  {
    item: 17,
    risk: 'M',
    penalty: 'Action required',
    details: 'Fire drill attendance was recorded without the drill dates.',
    recommendation: 'Record the date of every fire drill on the attendance register.',
  },
  {
    item: 18,
    risk: 'M',
    penalty: 'Important note',
    details: 'Most staff were not wearing name badges.',
    recommendation: 'Staff should wear a name badge or embroidered identification.',
  },
  {
    item: 20,
    risk: 'H',
    penalty: '-2',
    details: 'No annual operator assessments had been completed.',
    recommendation: 'Complete annual re-assessments for every formally trained RFA operator.',
  },
  {
    item: 25,
    risk: 'M',
    penalty: 'Action required',
    details: 'The kettle was located on the floor in the gym area.',
    recommendation: 'Move the kettle to a safer location.',
  },
  {
    item: 27,
    risk: 'M',
    penalty: 'Important note',
    details: 'KRAs were undated and did not list RFA specific tasks.',
    recommendation: 'Date all signed documents and include RFA tasks in the KRAs.',
  },
  {
    item: 30,
    risk: 'H',
    penalty: '-1',
    details: 'Scale calibration proof was incomplete and daily equipment checks were not done on the day of use.',
    recommendation: 'Complete calibration and daily checks on the day, not as a paper exercise.',
  },
  {
    item: 33,
    risk: 'H',
    penalty: '-2',
    details: 'PWC and FWC test elements had missing bolts and incomplete condition checks.',
    recommendation: 'Repair test elements and complete the required condition checks.',
  },
  {
    item: 37,
    risk: 'M',
    penalty: '-1',
    details: 'Basic abilities screening for high risk clients was not implemented.',
    recommendation: 'Perform basic abilities screening with high risk clients as per RFASOP030.',
  },
  {
    item: 44,
    risk: 'H',
    penalty: '-1',
    details: 'Selection and performance of PWC and FWC test elements required attention on the quality review.',
    recommendation: 'Refer to the quality review and correct test element selection.',
  },
  {
    item: 47,
    risk: 'H',
    penalty: '-1',
    details: 'Data capturing concerns were raised on a large share of the reviewed cases.',
    recommendation: 'Accurate data capturing is essential for capacity-to-work recommendations.',
  },
  {
    item: 49,
    risk: 'H',
    penalty: '-1',
    details: 'RFASOP003, RFASOP006, RFASOP008, RFASOP014, RFASOP024 and RFASOP025 were not applied consistently.',
    recommendation: 'Apply the RFA procedures consistently and review them regularly.',
  },
  {
    item: 53,
    risk: 'H',
    penalty: '-1',
    details: 'The job risk profile library was outdated.',
    recommendation: 'Revise the job risk profiles so they reflect the inherent requirements of each occupation.',
  },
  {
    item: 54,
    risk: 'M',
    penalty: '-1',
    details: 'RFA reports omitted information needed for a well-informed fitness-to-work decision.',
    recommendation: 'Include all necessary capacity-to-work information in the report.',
  },
  {
    item: 57,
    risk: 'M',
    penalty: 'Action required',
    details: 'Confidentiality agreements were not signed by every staff member working with RFA client data.',
    recommendation: 'All staff, including locums, must sign the confidentiality agreement.',
  },
  {
    item: 62,
    risk: 'M',
    penalty: 'Action required',
    details: 'The compliance undertaking was not used with vocational rehabilitation clients.',
    recommendation: 'Implement the compliance undertaking with all rehabilitation clients.',
  },
  {
    item: 67,
    risk: 'M',
    penalty: 'Action required',
    details: 'Audit documentation was not available one week before the unannounced audit.',
    recommendation: 'Submit audit documentation one week before the scheduled audit date.',
  },
];

async function loadDemoPhoto(path: string): Promise<Blob> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Could not load sample photo ${path}`);
  }
  return response.blob();
}

function documentationFor(auditId: string, stamp: string, dates: Record<string, [string, string, string]>): DocumentationItem[] {
  return DOCUMENTATION_TEMPLATES.map((template) => {
    const sample = dates[template.key];
    return {
      id: `${auditId}:${template.key}`,
      auditId,
      category: template.category,
      title: template.title,
      relatedItemNumbers: template.relatedItemNumbers,
      lastDate: sample?.[0] ?? '',
      nextDueDate: sample?.[1] ?? '',
      notes: sample?.[2] ?? '',
      updatedAt: stamp,
    };
  });
}

function qrFor2026(auditId: string, stamp: string): QrReview {
  const review = emptyQrReview(auditId);
  review.dateRange = '01/01/2026 to 31/03/2026';
  review.updatedAt = stamp;
  review.categories.dataCapturing = {
    requiringAttention: 11,
    casesReviewed: 50,
    comments: 'Heart rate, consent and job title fields were incomplete on several reviewed cases.',
  };
  review.categories.procedures = {
    requiringAttention: 8,
    casesReviewed: 50,
    comments: 'RFASOP006, RFASOP008, RFASOP014, RFASOP024 and RFASOP025 were not applied consistently.',
  };
  review.categories.rfasop003 = {
    requiringAttention: 6,
    casesReviewed: 50,
    comments: 'RFASOP003 requires attention. Medical cases were not always supervised as documented.',
  };
  review.categories.selection = {
    requiringAttention: 9,
    casesReviewed: 50,
    comments: 'Selection and performance of PWC and FWC test elements requires attention.',
  };
  review.categories.interpretation = {
    requiringAttention: 10,
    casesReviewed: 50,
    comments: 'Reports omitted information needed for a well-informed fitness-to-work decision.',
  };
  review.categories.timeTrial = {
    requiringAttention: 7,
    casesReviewed: 50,
    comments: 'Turnaround time should be reviewed against the 480 minute benchmark.',
  };
  return review;
}

function qrFor2025(auditId: string, stamp: string): QrReview {
  const review = emptyQrReview(auditId);
  review.dateRange = '01/06/2025 to 31/08/2025';
  review.updatedAt = stamp;
  review.categories.dataCapturing = {
    requiringAttention: 18,
    casesReviewed: 50,
    comments: 'Data capturing was incomplete on a large share of reviewed cases.',
  };
  review.categories.procedures = {
    requiringAttention: 14,
    casesReviewed: 50,
    comments: 'Several RFA procedures were not followed during the unannounced review.',
  };
  review.categories.rfasop003 = {
    requiringAttention: 12,
    casesReviewed: 50,
    comments: 'RFASOP003 was not applied consistently.',
  };
  review.categories.selection = {
    requiringAttention: 15,
    casesReviewed: 50,
    comments: 'Test element selection did not match the job requirements on several cases.',
  };
  review.categories.interpretation = {
    requiringAttention: 16,
    casesReviewed: 50,
    comments: 'Interpretation and reporting required urgent attention.',
  };
  review.categories.timeTrial = {
    requiringAttention: 11,
    casesReviewed: 50,
    comments: 'Assessment and report turnaround regularly exceeded 480 minutes.',
  };
  return review;
}

async function buildSampleBundle(options: {
  auditId: string;
  auditDate: string;
  documentNumber: string;
  auditType: AuditMeta['auditType'];
  findings: DemoFinding[];
  photos: boolean;
  actionPlanDueDate: string;
  actionPlanStatus: 'Pending' | 'Received';
  qr: QrReview;
  documentationDates: Record<string, [string, string, string]>;
}): Promise<AuditBundle> {
  const stamp = nowIso();
  const findings = new Map(options.findings.map((finding) => [finding.item, finding]));
  const audit: AuditMeta = {
    id: options.auditId,
    centreName: 'Occ-T is Ability Klerksdorp RFA Centre',
    auditDate: options.auditDate,
    documentNumber: options.documentNumber,
    auditorName: 'Tamryn Idsardi',
    personnelPresent:
      'Pascal Mphahlele, Jakob Kayembe, Mokgadi Maruma, Petunia Khohlooa, Innocent Ingwane, Refilwe Khohlooa, Zokhanyo Tantata',
    preparedFor: 'Pascal Mphahlele',
    auditType: options.auditType,
    status: 'Completed',
    isSample: true,
    createdAt: stamp,
    updatedAt: stamp,
    sectionDeductionOverrides: {},
    signOffNames: 'Tamryn Idsardi, Daleen Schoombee',
    isArchived: false,
    lockedAt: stamp,
    lockedBy: 'Tamryn Idsardi',
    createdByUserId: '',
    updatedByUserId: '',
    createdByEmail: '',
    updatedByEmail: '',
    createdByName: 'Tamryn Idsardi',
    updatedByName: 'Tamryn Idsardi',
  };

  const responses: ItemResponse[] = CHECKLIST_ITEMS.map((item) => {
    const finding = findings.get(item.number);
    return {
      id: responseId(options.auditId, item.number),
      auditId: options.auditId,
      itemNumber: item.number,
      riskControl: finding?.risk ?? 'L',
      penalty: finding?.penalty ?? 'N/A',
      details:
        finding?.details ??
        'No limitations noted on the day of the audit. Sample data for demonstration.',
      recommendation: finding?.recommendation ?? 'Practice to continue.',
      updatedAt: stamp,
      detailsFromQr: false,
      updatedByUserId: '',
      updatedByEmail: '',
      updatedByName: 'Tamryn Idsardi',
    };
  });

  const photos: PhotoRecord[] = [];
  if (options.photos) {
    const photoSpecs = [
      {
        itemNumber: 7,
        path: '/demo/A07_demo_paint.jpg',
        caption: 'Sample: lighting concern in the gym area.',
      },
      {
        itemNumber: 9,
        path: '/demo/B09_demo_board.jpg',
        caption: 'Sample: safety notice board without the emergency fire procedure.',
      },
      {
        itemNumber: 33,
        path: '/demo/D23_demo_light.jpg',
        caption: 'Sample: test element condition requiring attention.',
      },
    ];
    for (const spec of photoSpecs) {
      try {
        const blob = await loadDemoPhoto(spec.path);
        photos.push({
          id: newId(),
          auditId: options.auditId,
          itemNumber: spec.itemNumber,
          filename: `${ITEM_BY_NUMBER[spec.itemNumber].sectionId}${String(spec.itemNumber).padStart(2, '0')}_01.jpg`,
          caption: spec.caption,
          mimeType: 'image/jpeg',
          blob,
          createdAt: stamp,
          createdByUserId: '',
          createdByEmail: '',
          createdByName: 'Tamryn Idsardi',
          syncedAt: '',
        });
      } catch {
        // Sample photos are optional if the demo assets are unavailable.
      }
    }
  }

  const score = scoreAudit(audit, responses, photos);
  const followUp = buildFollowUpSchedule(
    audit.id,
    audit.centreName,
    audit.auditDate,
    score.percent,
  );
  followUp.actionPlanDueDate = options.actionPlanDueDate;
  followUp.actionPlanStatus = options.actionPlanStatus;
  const interval = followUpIntervalMonths(score.percent);
  followUp.meetings = followUp.meetings.map((meeting, index) => ({
    ...meeting,
    date: addMonthsIso(options.actionPlanDueDate, interval * (index + 1)),
  }));

  return {
    audit,
    responses,
    photos,
    documentationItems: documentationFor(options.auditId, stamp, options.documentationDates),
    docAttachments: [],
    qrReview: options.qr,
    followUp,
  };
}

export async function createDemoAuditBundle(): Promise<AuditBundle> {
  const stamp = nowIso();
  return buildSampleBundle({
    auditId: SAMPLE_AUDIT_ID,
    auditDate: '2026-04-16',
    documentNumber: '01/2026',
    auditType: 'Out-of-Cycle',
    findings: SAMPLE_FINDINGS,
    photos: true,
    actionPlanDueDate: '2026-06-19',
    actionPlanStatus: 'Pending',
    qr: qrFor2026(SAMPLE_AUDIT_ID, stamp),
    documentationDates: {
      'scale-calibration': ['2026-02-12', '2027-02-12', 'Certificate on file. Scale function still needs investigation.'],
      'hr-monitors': ['2026-04-10', '2026-05-10', 'Checks recorded. Confirm they are done on the day of use.'],
      'thermometer-calibration': ['2025-11-03', '2026-11-03', 'Calibration certificate available.'],
      'treadmill-service': ['2025-08-20', '2026-08-20', 'Annual service due. Roaming occupations are assessed.'],
      'fire-extinguisher': ['2026-03-28', '2026-04-28', 'Monthly inspection recorded.'],
      hpcsa: ['2026-01-15', '2027-03-31', 'Therapist HPCSA registration current.'],
      'operator-assessment': ['', '2026-04-16', 'No proof of completed annual operator assessments on the audit day.'],
      'first-aid': ['2025-09-01', '2027-09-01', 'First aid certificates available for nominated staff.'],
      'fire-training': ['2025-10-12', '2026-10-12', 'Fire prevention training attendance on file.'],
      cpd: ['2026-02-04', '2026-12-31', 'In-service training recorded. Keep CPD evidence with the staff file.'],
      'rfasop-review': ['2025-06-18', '2026-06-18', 'SOP review is due. RFASOP003 still requires attention.'],
      'emergency-plan': ['2025-07-22', '2026-07-22', 'Emergency controller role still needs to be named.'],
      'hygiene-procedure': ['2025-05-09', '2026-05-09', 'A comprehensive hygiene procedure is still outstanding.'],
      cops: ['2025-03-11', '2026-03-11', 'Company codes of practice are incomplete for frequent users.'],
      'biological-monitoring': ['2026-01-20', '2026-04-20', 'Quarterly monitoring recorded.'],
      'stock-control': ['2026-03-31', '2026-04-30', 'Daily and monthly stock control is not consistent.'],
    },
  });
}

export async function createPriorDemoAuditBundle(): Promise<AuditBundle> {
  const stamp = nowIso();
  return buildSampleBundle({
    auditId: SAMPLE_PRIOR_AUDIT_ID,
    auditDate: '2025-09-18',
    documentNumber: '02/2025',
    auditType: 'Out-of-Cycle',
    findings: PRIOR_FINDINGS,
    photos: false,
    actionPlanDueDate: '2025-11-18',
    actionPlanStatus: 'Received',
    qr: qrFor2025(SAMPLE_PRIOR_AUDIT_ID, stamp),
    documentationDates: {
      'scale-calibration': ['2025-01-16', '2026-01-16', 'Calibration certificate was available.'],
      'operator-assessment': ['', '2025-09-18', 'Annual operator assessments had not been completed.'],
      'treadmill-service': ['2024-08-14', '2025-08-14', 'Annual treadmill service was overdue.'],
    },
  });
}

export async function createAllDemoAuditBundles(): Promise<AuditBundle[]> {
  return [await createPriorDemoAuditBundle(), await createDemoAuditBundle()];
}

export const SAMPLE_AUDIT_ID = 'sample-klerksdorp-2026';
export const SAMPLE_PRIOR_AUDIT_ID = 'sample-klerksdorp-2025';
