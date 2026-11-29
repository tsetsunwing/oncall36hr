/** 創建頁用嘅選項庫（下拉／按鈕；唔要求護士手打 ID）。 */

export interface Option {
  readonly id: string;
  readonly label: string;
}

export const DIAGNOSIS_PRESETS: readonly (Option & {
  readonly nameZh: string;
  readonly nameEn: string;
  readonly searchTerms: readonly string[];
})[] = [
  {
    id: 'pneumonia',
    label: '社區型肺炎 / CAP',
    nameZh: '社區型肺炎',
    nameEn: 'Community-acquired pneumonia',
    searchTerms: ['肺炎', 'pneumonia', 'LRTI', 'CAP'],
  },
  {
    id: 'uti',
    label: '泌尿道感染 / UTI',
    nameZh: '泌尿道感染',
    nameEn: 'Urinary tract infection',
    searchTerms: ['UTI', '尿路感染'],
  },
  {
    id: 'cellulitis',
    label: '蜂窩組織炎',
    nameZh: '蜂窩組織炎',
    nameEn: 'Cellulitis',
    searchTerms: ['cellulitis', '軟組織感染'],
  },
  {
    id: 'copd',
    label: 'COPD 急性加劇',
    nameZh: '慢性阻塞性肺病急性加劇',
    nameEn: 'COPD exacerbation',
    searchTerms: ['COPD', 'AECOPD'],
  },
  {
    id: 'heart-failure',
    label: '心衰竭',
    nameZh: '心衰竭',
    nameEn: 'Heart failure',
    searchTerms: ['HF', 'CHF', '心衰'],
  },
  {
    id: 'acs',
    label: '急性冠心綜合徵 / ACS',
    nameZh: '急性冠心綜合徵',
    nameEn: 'Acute coronary syndrome',
    searchTerms: ['ACS', 'MI', '心絞痛'],
  },
  {
    id: 'pe',
    label: '肺栓塞 / PE',
    nameZh: '肺栓塞',
    nameEn: 'Pulmonary embolism',
    searchTerms: ['PE', 'DVT'],
  },
  {
    id: 'sepsis',
    label: '敗血症',
    nameZh: '敗血症',
    nameEn: 'Sepsis',
    searchTerms: ['sepsis', '感染'],
  },
  {
    id: 'gi-bleed',
    label: '消化道出血',
    nameZh: '消化道出血',
    nameEn: 'GI bleed',
    searchTerms: ['UGIB', 'GI bleed'],
  },
  {
    id: 'hypertension',
    label: '高血壓急症',
    nameZh: '高血壓急症',
    nameEn: 'Hypertensive emergency',
    searchTerms: ['HTN'],
  },
];

export const WARD_OPTIONS: readonly Option[] = [
  { id: 'MED', label: '內科病房 MED' },
  { id: 'SURG', label: '外科病房 SURG' },
  { id: 'AandE', label: '急症室 A&E' },
  { id: 'ICU', label: '深切治療部 ICU' },
];

export const SEX_OPTIONS: readonly Option[] = [
  { id: 'M', label: '男' },
  { id: 'F', label: '女' },
];

export const CODE_STATUS_OPTIONS: readonly Option[] = [
  { id: 'FULL', label: 'FULL（全力搶救）' },
  { id: 'DNACPR', label: 'DNACPR' },
  { id: 'LIMITED', label: 'LIMITED' },
];

export const COMPLEXITY_OPTIONS: readonly Option[] = [
  { id: 'SIMPLE', label: '簡單' },
  { id: 'STANDARD', label: '標準' },
  { id: 'COMPLEX', label: '複雜' },
];

export const ALLERGY_CHIPS: readonly Option[] = [
  { id: 'penicillin', label: '青黴素 penicillin' },
  { id: 'cephalosporin', label: '頭孢 cephalosporin' },
  { id: 'sulfa', label: '磺胺 sulfa' },
  { id: 'aspirin', label: '阿司匹林 aspirin' },
  { id: 'contrast', label: '造影劑 contrast' },
  { id: 'nkda', label: '無已知藥物過敏 NKDA' },
];

export const SYMPTOM_CHIPS: readonly string[] = [
  '氣促',
  '咳嗽有痰',
  '發冷',
  '發燒',
  '乏力',
  '頭暈',
  '胸痛',
  '吸氣胸口痛',
  '出冷汗',
  '心跳快',
  '喘到講唔到嘢',
  '感覺好轉',
  '少許咳嗽',
  '小便好痛',
  '下腹好痛',
  '小腿紅同痛',
];

export const STATE_PRESETS: readonly { readonly key: string; readonly labelZh: string }[] = [
  { key: 'INITIAL', labelZh: '初期不穩' },
  { key: 'WORSE', labelZh: '更差／休克樣' },
  { key: 'STABILISING', labelZh: '穩定緊' },
  { key: 'STABLE', labelZh: '已穩定' },
];

export const VITAL_BANDS: readonly (Option & {
  readonly vital: 'hr' | 'sbp' | 'dbp' | 'spo2' | 'rr' | 'temp' | 'wbc';
  readonly targetHint?: number;
})[] = [
  { id: 'hr_high_110_120', label: 'HR 偏高 110–120', vital: 'hr', targetHint: 112 },
  { id: 'hr_very_high', label: 'HR 很高', vital: 'hr', targetHint: 128 },
  { id: 'hr_near_normal', label: 'HR 近正常', vital: 'hr', targetHint: 92 },
  { id: 'sbp_normal_low', label: 'SBP 正常偏低', vital: 'sbp', targetHint: 104 },
  { id: 'sbp_shock', label: 'SBP 休克樣', vital: 'sbp', targetHint: 82 },
  { id: 'sbp_normal', label: 'SBP 正常', vital: 'sbp', targetHint: 118 },
  { id: 'dbp_normal_low', label: 'DBP 正常偏低', vital: 'dbp', targetHint: 62 },
  { id: 'dbp_shock', label: 'DBP 休克樣', vital: 'dbp', targetHint: 48 },
  { id: 'dbp_normal', label: 'DBP 正常', vital: 'dbp', targetHint: 72 },
  { id: 'spo2_92_95', label: 'SpO2 92–95%', vital: 'spo2', targetHint: 93 },
  { id: 'spo2_88_91', label: 'SpO2 88–91%', vital: 'spo2', targetHint: 88 },
  { id: 'spo2_ge_96', label: 'SpO2 ≥96%', vital: 'spo2', targetHint: 96 },
  { id: 'rr_high_22_26', label: 'RR 偏高 22–26', vital: 'rr', targetHint: 24 },
  { id: 'rr_very_high', label: 'RR 很高', vital: 'rr', targetHint: 28 },
  { id: 'rr_near_normal', label: 'RR 近正常', vital: 'rr', targetHint: 18 },
  { id: 'temp_fever_38_38_9', label: '體溫 發燒 38.0–38.9', vital: 'temp', targetHint: 38.4 },
  { id: 'temp_high_fever', label: '體溫 高熱', vital: 'temp', targetHint: 38.9 },
  { id: 'temp_near_normal', label: '體溫 近正常', vital: 'temp', targetHint: 37.6 },
  { id: 'wbc_high', label: 'WBC 偏高', vital: 'wbc', targetHint: 15.2 },
  { id: 'wbc_very_high', label: 'WBC 很高', vital: 'wbc', targetHint: 22.4 },
  { id: 'wbc_mild_high', label: 'WBC 輕微偏高', vital: 'wbc', targetHint: 13.1 },
];

export const RHYTHM_OPTIONS: readonly Option[] = [
  { id: 'SINUS_RHYTHM', label: 'Sinus rhythm' },
  { id: 'SINUS_TACHYCARDIA', label: 'Sinus tachycardia' },
  { id: 'SINUS_BRADYCARDIA', label: 'Sinus bradycardia' },
  { id: 'ATRIAL_FIBRILLATION', label: 'AF' },
  { id: 'SVT', label: 'SVT' },
  { id: 'VENTRICULAR_TACHYCARDIA', label: 'VT' },
];

export const CONSCIOUSNESS_OPTIONS: readonly Option[] = [
  { id: 'A', label: 'A（清醒）' },
  { id: 'V', label: 'V（對呼叫有反應）' },
  { id: 'P', label: 'P（對痛有反應）' },
  { id: 'U', label: 'U（無反應）' },
];

export const OXYGEN_DEVICES: readonly (Option & {
  readonly fields: readonly ('flow' | 'fio2' | 'venturi' | 'peep')[];
  readonly flowMin?: number;
  readonly flowMax?: number;
})[] = [
  { id: 'nc', label: '鼻導管 NC', fields: ['flow'], flowMin: 1, flowMax: 6 },
  { id: 'simple', label: '簡單面罩 Simple mask', fields: ['flow'], flowMin: 5, flowMax: 10 },
  { id: 'venturi', label: 'Venturi mask', fields: ['venturi'] },
  { id: 'nrbm', label: '非循環面罩 NRBM', fields: ['flow'], flowMin: 10, flowMax: 15 },
  { id: 'hfnc', label: '高流量鼻導管 HFNC', fields: ['flow', 'fio2'], flowMin: 10, flowMax: 60 },
  { id: 'niv', label: '無創通氣 NIV', fields: ['fio2', 'peep'] },
  { id: 'bvm', label: '球囊面罩 BVM', fields: ['flow'] },
  { id: 'invasive', label: '有創通氣', fields: ['fio2', 'peep'] },
];

export const OXYGEN_TARGETS: readonly Option[] = [
  { id: 'standard_94_98', label: '94–98%（一般）' },
  { id: 'copd_88_92', label: '88–92%（COPD／II 型風險）' },
  { id: 'high_gt_95', label: '>95%（特定情況）' },
  { id: 'full_100', label: '100%（搶救／嚴重）' },
];

export const VENTURI_OPTIONS: readonly Option[] = [
  { id: 'v24', label: '24%' },
  { id: 'v28', label: '28%' },
  { id: 'v35', label: '35%' },
  { id: 'v40', label: '40%' },
  { id: 'v60', label: '60%' },
];

export const HUMIDIFICATION_OPTIONS: readonly Option[] = [
  { id: 'none', label: '無加濕' },
  { id: 'bubble', label: 'Bubble' },
  { id: 'active', label: 'Active humidification' },
];

export const FLUID_PRESETS: readonly {
  readonly solutionRef: string;
  readonly route: string;
  readonly volumeMl: number;
  readonly frequencyOrBolus: string;
  readonly displayLine: string;
  readonly label: string;
}[] = [
  {
    label: 'NS 500 mL bolus',
    solutionRef: 'ns',
    route: 'IV',
    volumeMl: 500,
    frequencyOrBolus: 'bolus',
    displayLine: 'IV Normal Saline/NS 500 mL bolus',
  },
  {
    label: 'NS 1000 mL bolus',
    solutionRef: 'ns',
    route: 'IV',
    volumeMl: 1000,
    frequencyOrBolus: 'bolus',
    displayLine: 'IV Normal Saline/NS 1000 mL bolus',
  },
  {
    label: 'Hartmann 500 mL bolus',
    solutionRef: 'hartmann',
    route: 'IV',
    volumeMl: 500,
    frequencyOrBolus: 'bolus',
    displayLine: 'IV Hartmann 500 mL bolus',
  },
  {
    label: 'Maintenance NS 80 mL/h',
    solutionRef: 'ns',
    route: 'IV',
    volumeMl: 1000,
    frequencyOrBolus: '80 mL/h',
    displayLine: 'IV Normal Saline maintenance 80 mL/h',
  },
];

export const LAB_TEST_OPTIONS: readonly (Option & {
  readonly analyte: string;
  readonly unit: string;
})[] = [
  { id: 'lab.cbc', label: 'CBC / 全血細胞計數', analyte: 'wbc', unit: '×10⁹/L' },
  { id: 'lab.rft', label: 'RFT / 腎功能', analyte: 'creat', unit: 'µmol/L' },
  { id: 'lab.lft', label: 'LFT / 肝功能', analyte: 'alt', unit: 'U/L' },
  { id: 'lab.crp', label: 'CRP', analyte: 'crp', unit: 'mg/L' },
  { id: 'lab.abg', label: 'ABG / 動脈血氣', analyte: 'po2', unit: 'kPa' },
  { id: 'lab.troponin', label: 'Troponin', analyte: 'tni', unit: 'ng/L' },
  { id: 'lab.lactate', label: 'Lactate', analyte: 'lactate', unit: 'mmol/L' },
  { id: 'lab.clotting', label: 'Clotting', analyte: 'inr', unit: '' },
  { id: 'lab.ue', label: 'U&E', analyte: 'na', unit: 'mmol/L' },
  { id: 'poct.glucose', label: 'POCT Glucose', analyte: 'glucose', unit: 'mmol/L' },
];

export const RADIOLOGY_OPTIONS: readonly Option[] = [
  { id: 'img.cxr', label: 'Chest X-ray / 胸肺 X 光' },
  { id: 'img.cxr.erect', label: 'Erect CXR' },
  { id: 'img.ct.thorax', label: 'CT thorax' },
  { id: 'img.ctpa', label: 'CTPA' },
  { id: 'img.ct.brain', label: 'CT brain' },
  { id: 'img.ct.abdomen', label: 'CT abdomen/pelvis' },
  { id: 'img.us.abdomen', label: 'US abdomen' },
  { id: 'img.echo', label: 'Echo TTE' },
  { id: 'img.pocus', label: 'POCUS' },
  { id: 'img.doppler.legs', label: 'Doppler legs (DVT)' },
];

export const CXR_REPORT_PRESETS: readonly Option[] = [
  {
    id: 'rll_consol',
    label: '右下肺實變（CAP）',
  },
  {
    id: 'clear',
    label: '清晰、無實變',
  },
  {
    id: 'effusion',
    label: '胸腔積液',
  },
];

export const CXR_REPORT_TEXT: Record<string, string> = {
  rll_consol: 'Right lower zone consolidation. No pleural effusion or pneumothorax.',
  clear: 'Clear lung fields. No consolidation, effusion or pneumothorax.',
  effusion:
    'Blunting of costophrenic angle; possible pleural effusion. Clinical correlation advised.',
};

/** 病房非重症 CAP 常用藥／類（可多選）。 */
export const ABX_DRUG_OPTIONS: readonly Option[] = [
  { id: 'ceftriaxone', label: 'Ceftriaxone' },
  { id: 'cefotaxime', label: 'Cefotaxime' },
  { id: 'amoxicillin-clavulanate', label: 'Amoxicillin-clavulanate' },
  { id: 'class.iv_beta_lactam_cap_ward', label: '類：IV β-lactam（病房 CAP）' },
  { id: 'doxycycline', label: 'Doxycycline' },
  { id: 'azithromycin', label: 'Azithromycin' },
  { id: 'clarithromycin', label: 'Clarithromycin' },
  { id: 'class.macrolide', label: '類：Macrolide' },
  { id: 'levofloxacin', label: 'Levofloxacin' },
  { id: 'moxifloxacin', label: 'Moxifloxacin' },
  { id: 'class.respiratory_fluoroquinolone', label: '類：Respiratory FQ' },
];

export const ABX_REGIMEN_PRESETS: readonly {
  readonly id: string;
  readonly labelZh: string;
  readonly parts: readonly {
    readonly partIndex: number;
    readonly anyOfDrugOrClassRefs: readonly string[];
  }[];
}[] = [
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
        anyOfDrugOrClassRefs: ['doxycycline', 'azithromycin', 'clarithromycin', 'class.macrolide'],
      },
    ],
  },
  {
    id: 'ward_B',
    labelZh: 'Respiratory FQ monotherapy',
    parts: [
      {
        partIndex: 1,
        anyOfDrugOrClassRefs: ['levofloxacin', 'moxifloxacin', 'class.respiratory_fluoroquinolone'],
      },
    ],
  },
];

export const ATTAINMENT_KEYS: readonly Option[] = [
  { id: 'oxygen_complete', label: 'oxygen_complete（給氧達標）' },
  { id: 'fluid_complete', label: 'fluid_complete（液體達標）' },
  { id: 'abx_ward_regimen', label: 'abx_ward_regimen（病房抗生素達標）' },
];

export function bandsFor(vital: (typeof VITAL_BANDS)[number]['vital']): Option[] {
  return VITAL_BANDS.filter((b) => b.vital === vital).map((b) => ({ id: b.id, label: b.label }));
}

export function targetHintFor(bandId: string): number | null {
  return VITAL_BANDS.find((b) => b.id === bandId)?.targetHint ?? null;
}
