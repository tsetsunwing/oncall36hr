/**
 * 顯式抗生素與自訂類別對照表（Decision 6）。
 * 所有新增條目及類別對照一律標註 PENDING_CLINICAL_REVIEW 且預設 active: false（永不自動啟用）。
 * 嚴禁假設同類藥物可隨意互換（assumeInterchangeable: false），只依明確列出的成員比對。
 */
import type { ReviewStatus } from './schema/m2Tables';

export type PharmacologicalClass =
  | 'cephalosporin_3g'
  | 'penicillin_beta_lactamase_inhibitor'
  | 'tetracycline'
  | 'macrolide'
  | 'respiratory_fluoroquinolone';

export interface AntibioticDrugMapEntry {
  readonly drugId: string;
  readonly formularyId: string;
  readonly catalogId: string;
  readonly treatmentDrugId: string;
  readonly pharmacologicalClass: PharmacologicalClass;
  readonly allergyClasses: readonly string[];
  readonly reviewStatus: ReviewStatus;
  readonly active: boolean;
  readonly note: string;
}

export interface AntibioticClassMapping {
  readonly classRef: string;
  readonly labelZh: string;
  readonly members: readonly string[];
  /** 不假設同類藥物可互換，只表示明確列入此方案候選清單之藥典成員。 */
  readonly assumeInterchangeable: false;
  readonly reviewStatus: ReviewStatus;
  readonly active: boolean;
  readonly note: string;
}

export const ANTIBIOTIC_DRUG_ENTRIES: readonly AntibioticDrugMapEntry[] = [
  {
    drugId: 'ceftriaxone',
    formularyId: 'ceftriaxone',
    catalogId: 'drug.ceftriaxone',
    treatmentDrugId: 'ceftriaxone--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'cephalosporin_3g',
    allergyClasses: ['cephalosporin'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '既有藥典條目對應；待臨床審核與方案簽核。',
  },
  {
    drugId: 'cefotaxime',
    formularyId: 'cefotaxime',
    catalogId: 'drug.cefotaxime',
    treatmentDrugId: 'cefotaxime--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'cephalosporin_3g',
    allergyClasses: ['cephalosporin'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '草稿補錄；待臨床審核劑量、途徑與過敏把關規則。',
  },
  {
    drugId: 'amoxicillin-clavulanate',
    formularyId: 'amoxicillin-clavulanate',
    catalogId: 'drug.augmentin',
    treatmentDrugId: 'augmentin-or-equiv--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'penicillin_beta_lactamase_inhibitor',
    allergyClasses: ['penicillin'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '顯式對應 Augmentin (OR EQUIV) 與 drug.augmentin；待臨床審核。',
  },
  {
    drugId: 'doxycycline',
    formularyId: 'doxycycline',
    catalogId: 'drug.doxycycline',
    treatmentDrugId: 'doxycycline--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'tetracycline',
    allergyClasses: ['tetracycline'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '草稿補錄（四環素類，非大環內酯類）；待臨床審核。',
  },
  {
    drugId: 'azithromycin',
    formularyId: 'azithromycin',
    catalogId: 'drug.azithromycin',
    treatmentDrugId: 'azithromycin--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'macrolide',
    allergyClasses: ['macrolide'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '草稿補錄全身用藥（排除眼藥水 azithromycin-eye）；待臨床審核。',
  },
  {
    drugId: 'clarithromycin',
    formularyId: 'clarithromycin',
    catalogId: 'drug.clarithromycin',
    treatmentDrugId: 'clarithromycin--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'macrolide',
    allergyClasses: ['macrolide'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '草稿補錄；待臨床審核。',
  },
  {
    drugId: 'levofloxacin',
    formularyId: 'levofloxacin',
    catalogId: 'drug.levofloxacin',
    treatmentDrugId: 'levofloxacin--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'respiratory_fluoroquinolone',
    allergyClasses: ['fluoroquinolone'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '草稿補錄全身用藥（排除眼藥水 levofloxacin-eye）；待臨床審核。',
  },
  {
    drugId: 'moxifloxacin',
    formularyId: 'moxifloxacin',
    catalogId: 'drug.moxifloxacin',
    treatmentDrugId: 'moxifloxacin--antibacterial-drugs--general-drugs',
    pharmacologicalClass: 'respiratory_fluoroquinolone',
    allergyClasses: ['fluoroquinolone'],
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '草稿補錄全身用藥（排除眼藥水 moxifloxacin-eye）；待臨床審核。',
  },
];

export const ANTIBIOTIC_CLASS_MAPPINGS: readonly AntibioticClassMapping[] = [
  {
    classRef: 'class.iv_beta_lactam_cap_ward',
    labelZh: '病房非重症 CAP 靜脈 β-內醯胺方案候選藥',
    members: ['ceftriaxone', 'cefotaxime', 'amoxicillin-clavulanate'],
    assumeInterchangeable: false,
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '僅作為 CAP 病房方案明確候選清單，不代表不同 β-內醯胺於其他適應症或過敏情況可互換；待臨床審核。',
  },
  {
    classRef: 'class.macrolide',
    labelZh: '大環內酯類明確清單（不含 doxycycline）',
    members: ['azithromycin', 'clarithromycin'],
    assumeInterchangeable: false,
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '僅列出 azithromycin 與 clarithromycin（不含其他未審大環內酯類，亦不含 doxycycline）；待臨床審核。',
  },
  {
    classRef: 'class.respiratory_fluoroquinolone',
    labelZh: '呼吸道氟喹諾酮類明確清單',
    members: ['levofloxacin', 'moxifloxacin'],
    assumeInterchangeable: false,
    reviewStatus: 'PENDING_CLINICAL_REVIEW',
    active: false,
    note: '僅列出全身用 levofloxacin 與 moxifloxacin（不含 ciprofloxacin 或眼藥水製劑）；待臨床審核。',
  },
];

const ENTRY_BY_DRUG_ID = new Map(ANTIBIOTIC_DRUG_ENTRIES.map((e) => [e.drugId, e]));
const ENTRY_BY_CATALOG_ID = new Map(ANTIBIOTIC_DRUG_ENTRIES.map((e) => [e.catalogId, e]));
const ENTRY_BY_TREATMENT_DRUG_ID = new Map(
  ANTIBIOTIC_DRUG_ENTRIES.map((e) => [e.treatmentDrugId, e]),
);
const CLASS_BY_REF = new Map(ANTIBIOTIC_CLASS_MAPPINGS.map((c) => [c.classRef, c]));

export function antibioticEntryByDrugId(drugId: string): AntibioticDrugMapEntry | undefined {
  return ENTRY_BY_DRUG_ID.get(drugId);
}

export function antibioticEntryByCatalogId(catalogId: string): AntibioticDrugMapEntry | undefined {
  return ENTRY_BY_CATALOG_ID.get(catalogId);
}

export function antibioticEntryByTreatmentDrugId(
  treatmentDrugId: string,
): AntibioticDrugMapEntry | undefined {
  return ENTRY_BY_TREATMENT_DRUG_ID.get(treatmentDrugId);
}

export function antibioticClassMapping(classRef: string): AntibioticClassMapping | undefined {
  return CLASS_BY_REF.get(classRef);
}

/** 展開明確藥物或類別參考；未知參考回傳空陣列，不作模糊推斷。 */
export function expandAntibioticRef(ref: string): readonly string[] {
  if (ref.startsWith('class.')) {
    return CLASS_BY_REF.get(ref)?.members ?? [];
  }
  return ENTRY_BY_DRUG_ID.has(ref) ? [ref] : [];
}

/** 同類藥物不假設可互換；只有在方案明確列出兩者時才可同時被方案接受。 */
export function areSameClassDrugsInterchangeable(): false {
  return false;
}
