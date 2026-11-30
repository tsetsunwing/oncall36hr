import type { CasePack } from './types';
import { CASE_PACK_VERSION } from './types';

/** 同 content-review/case-pack 示例對齊嘅內建肺炎病房層包（PENDING 審核）。 */
export const EXAMPLE_CAP_WARD_PACK: CasePack = {
  packVersion: CASE_PACK_VERSION,
  reviewStatus: 'PENDING_CLINICAL_REVIEW',
  caseId: 'cap-ward-01',
  wardCode: 'MED',
  diagnosis: {
    id: 'pneumonia',
    nameZh: '社區型肺炎',
    nameEn: 'Community-acquired pneumonia',
    searchTerms: ['肺炎', 'pneumonia', 'LRTI'],
  },
  patient: {
    codeStatus: 'FULL',
    complexity: 'COMPLEX',
    difficulty: 'INTERMEDIATE',
    complaint: '發燒、咳嗽、氣促',
    allergies: ['penicillin'],
    symptomsInitial: ['氣促', '發冷', '咳嗽有痰'],
    pastHistory: [],
    bindPatientName: false,
  },
  course: {
    initialState: 'INITIAL',
    states: [
      {
        key: 'INITIAL',
        labelZh: '初期不穩',
        symptoms: ['氣促', '發冷', '咳嗽有痰'],
        vitals: {
          hr: { bandId: 'hr_high_110_120', targetHint: 112 },
          sbp: { bandId: 'sbp_normal_low', targetHint: 104 },
          dbp: { bandId: 'dbp_normal_low', targetHint: 62 },
          spo2: { bandId: 'spo2_92_95', targetHint: 93 },
          rr: { bandId: 'rr_high_22_26', targetHint: 24 },
          temp: { bandId: 'temp_fever_38_38_9', targetHint: 38.4 },
        },
        rhythm: 'SINUS_RHYTHM',
        consciousness: 'A',
        pain0to10: 3,
      },
      {
        key: 'WORSE',
        labelZh: '更差／休克樣',
        symptoms: ['頭暈', '氣促', '乏力'],
        vitals: {
          hr: { bandId: 'hr_very_high', targetHint: 128 },
          sbp: { bandId: 'sbp_shock', targetHint: 82 },
          dbp: { bandId: 'dbp_shock', targetHint: 48 },
          spo2: { bandId: 'spo2_88_91', targetHint: 88 },
          rr: { bandId: 'rr_very_high', targetHint: 28 },
          temp: { bandId: 'temp_high_fever', targetHint: 38.9 },
        },
        consciousness: 'A',
        pain0to10: 4,
      },
      {
        key: 'STABILISING',
        labelZh: '穩定緊',
        symptoms: ['感覺好轉', '少許咳嗽'],
        vitals: {
          hr: { bandId: 'hr_near_normal', targetHint: 92 },
          sbp: { bandId: 'sbp_normal', targetHint: 118 },
          dbp: { bandId: 'dbp_normal', targetHint: 72 },
          spo2: { bandId: 'spo2_ge_96', targetHint: 96 },
          rr: { bandId: 'rr_near_normal', targetHint: 18 },
          temp: { bandId: 'temp_near_normal', targetHint: 37.6 },
        },
        consciousness: 'A',
        pain0to10: 2,
      },
    ],
    transitions: [
      {
        from: 'INITIAL',
        to: 'STABILISING',
        plainRuleZh: '病房層合格抗生素＋完整給氧 → 好轉',
        requireTreatmentAll: ['abx_ward_regimen', 'oxygen_complete'],
        failIfMissingAny: [],
        windowHours: 1,
      },
      {
        from: 'INITIAL',
        to: 'WORSE',
        plainRuleZh: '缺達標太耐 → 惡化',
        requireTreatmentAll: [],
        failIfMissingAny: ['abx_ward_regimen', 'oxygen_complete'],
        windowHours: 3,
      },
    ],
  },
  labs: [
    {
      testRef: 'lab.cbc',
      resultId: 'res.cbc',
      required: true,
      stateKey: 'INITIAL',
      analyte: 'wbc',
      bandId: 'wbc_high',
      value: 15.2,
      unit: '×10⁹/L',
    },
  ],
  radiology: [
    {
      studyRef: 'img.cxr',
      resultId: 'res.cxr',
      required: true,
      stateKey: 'INITIAL',
      textReport: 'Right lower zone consolidation. No pleural effusion or pneumothorax.',
    },
  ],
  treatment: {
    oxygen: {
      deviceId: 'nc',
      flowLmin: 4,
      spo2TargetId: 'standard_94_98',
      humidificationId: 'none',
      attainmentKey: 'oxygen_complete',
    },
    fluids: [
      {
        solutionRef: 'ns',
        route: 'IV',
        volumeMl: 500,
        frequencyOrBolus: 'bolus',
        displayLine: 'IV Normal Saline/NS 500 mL bolus',
        attainmentKey: 'fluid_complete',
      },
    ],
    antibiotics: {
      setting: 'inpatient_ward_non_severe',
      attainmentKey: 'abx_ward_regimen',
      match: 'ANY_REGIMEN',
      regimens: [
        {
          id: 'ward_A',
          labelZh: 'IV β-lactam + doxy/macrolide',
          parts: [
            {
              partIndex: 1,
              anyOfDrugOrClassRefs: [
                'ceftriaxone',
                'cefotaxime',
                'amoxicillin-clavulanate',
                'class.iv_beta_lactam_cap_ward',
              ],
            },
            {
              partIndex: 2,
              anyOfDrugOrClassRefs: [
                'doxycycline',
                'azithromycin',
                'clarithromycin',
                'class.macrolide',
              ],
            },
          ],
        },
        {
          id: 'ward_B',
          labelZh: 'Respiratory FQ monotherapy',
          parts: [
            {
              partIndex: 1,
              anyOfDrugOrClassRefs: [
                'levofloxacin',
                'moxifloxacin',
                'class.respiratory_fluoroquinolone',
              ],
            },
          ],
        },
      ],
      allergyDoNotBlock: true,
      allergyPenicillinClasses: ['penicillin'],
      windowHours: 1,
    },
  },
  rounds: [
    {
      category: 'HISTORY',
      questionZh: '呢位肺炎病人，你會問啲咩病史？點解？',
      keyFactChips: [
        'chip.cap.fever_cough_sputum_sob',
        'chip.cap.elderly_atypical',
        'chip.cap.smoking_lung_immuno_abx',
      ],
      hintChips: ['chip.hint.fever_cough', 'chip.hint.elderly', 'chip.hint.smoking'],
    },
    { category: 'PATHOLOGY', questionZh: '（待填）', keyFactChips: [], hintChips: [] },
    { category: 'PHARMACOLOGY', questionZh: '（待填）', keyFactChips: [], hintChips: [] },
  ],
  notesForMerge: '創建頁殼示例；未 merge 入引擎。',
};
