import { CASE_PACK_VERSION, type CasePack } from './types';

/** 空白病例包（創建頁「新 scenario」）。 */
export function createBlankCasePack(caseId = 'new-case-01'): CasePack {
  return {
    packVersion: CASE_PACK_VERSION,
    reviewStatus: 'DRAFT',
    caseId,
    wardCode: 'MED',
    diagnosis: {
      id: '',
      nameZh: '',
      nameEn: '',
      searchTerms: [],
    },
    patient: {
      age: 0,
      sex: '',
      codeStatus: 'FULL',
      complexity: 'STANDARD',
      complaint: '',
      allergies: [],
      symptomsInitial: [],
      pastHistory: [],
      bindPatientName: false,
    },
    course: {
      initialState: 'INITIAL',
      states: [
        {
          key: 'INITIAL',
          labelZh: '初期不穩',
          symptoms: [],
          vitals: {
            hr: { bandId: '' },
            sbp: { bandId: '' },
            dbp: { bandId: '' },
            spo2: { bandId: '' },
            rr: { bandId: '' },
            temp: { bandId: '' },
          },
        },
      ],
      transitions: [],
    },
    labs: [],
    radiology: [],
    treatment: {
      oxygen: {
        deviceId: 'nc',
        flowLmin: null,
        spo2TargetId: 'standard_94_98',
        humidificationId: 'none',
        attainmentKey: 'oxygen_complete',
      },
      fluids: [],
      antibiotics: {
        setting: 'inpatient_ward_non_severe',
        attainmentKey: 'abx_ward_regimen',
        match: 'ANY_REGIMEN',
        regimens: [],
        allergyDoNotBlock: true,
        allergyPenicillinClasses: ['penicillin'],
        windowHours: null,
      },
    },
    rounds: [
      { category: 'HISTORY', questionZh: '', keyFactChips: [], hintChips: [] },
      { category: 'PATHOLOGY', questionZh: '', keyFactChips: [], hintChips: [] },
      { category: 'PHARMACOLOGY', questionZh: '', keyFactChips: [], hintChips: [] },
    ],
    notesForMerge: '',
  };
}
