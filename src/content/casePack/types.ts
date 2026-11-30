/** 病例包 Schema v1（創建頁 ↔ JSON ↔ CSV）。 */

export const CASE_PACK_VERSION = 1;

export type RefOrNew = { readonly ref: string } | { readonly new: string; readonly label: string };

export interface VitalBand {
  readonly bandId: string;
  readonly labelZh?: string;
  readonly targetHint?: number | null;
}

export interface CasePackState {
  readonly key: string;
  readonly labelZh: string;
  readonly symptoms: readonly string[];
  readonly vitals: {
    readonly hr: VitalBand;
    readonly sbp: VitalBand;
    readonly dbp: VitalBand;
    readonly spo2: VitalBand;
    readonly rr: VitalBand;
    readonly temp: VitalBand;
  };
  readonly rhythm?: string;
  readonly consciousness?: string;
  readonly pain0to10?: number | null;
}

export interface CasePackTransition {
  readonly from: string;
  readonly to: string;
  readonly plainRuleZh: string;
  readonly requireTreatmentAll: readonly string[];
  readonly failIfMissingAny: readonly string[];
  readonly windowHours?: number | null;
  readonly windowMinutes?: number | null;
}

export interface CasePackLabRow {
  readonly testRef: string;
  readonly resultId?: string;
  readonly required: boolean;
  readonly stateKey: string;
  readonly analyte: string;
  readonly bandId?: string;
  readonly value?: number | null;
  readonly unit?: string;
}

export interface CasePackRadiology {
  readonly studyRef: string;
  readonly resultId?: string;
  readonly required: boolean;
  readonly stateKey: string;
  readonly textReport: string;
}

export interface CasePackOxygen {
  readonly deviceId: string;
  readonly flowLmin?: number | null;
  readonly fio2Pct?: number | null;
  readonly venturiOptionId?: string;
  readonly peepCmh2o?: number | null;
  readonly spo2TargetId: string;
  readonly humidificationId?: string;
  readonly attainmentKey: string;
}

export interface CasePackFluid {
  readonly solutionRef: string;
  readonly route: string;
  readonly volumeMl: number;
  readonly frequencyOrBolus: string;
  readonly displayLine: string;
  readonly attainmentKey: string;
}

export interface CasePackAbxPart {
  readonly partIndex: number;
  readonly anyOfDrugOrClassRefs: readonly string[];
}

export interface CasePackAbxRegimen {
  readonly id: string;
  readonly labelZh: string;
  readonly parts: readonly CasePackAbxPart[];
}

export interface CasePackAntibiotics {
  readonly setting: 'inpatient_ward_non_severe';
  readonly attainmentKey: string;
  readonly match: 'ANY_REGIMEN';
  readonly regimens: readonly CasePackAbxRegimen[];
  readonly allergyDoNotBlock: boolean;
  readonly allergyPenicillinClasses: readonly string[];
  readonly windowHours?: number | null;
}

export interface CasePackRound {
  readonly category: 'HISTORY' | 'PATHOLOGY' | 'PHARMACOLOGY';
  readonly questionZh: string;
  readonly keyFactChips: readonly string[];
  readonly hintChips: readonly string[];
}

export interface CasePack {
  readonly packVersion: typeof CASE_PACK_VERSION;
  readonly reviewStatus: string;
  readonly caseId: string;
  readonly wardCode: string;
  readonly diagnosis: {
    readonly id: string;
    readonly nameZh: string;
    readonly nameEn: string;
    readonly searchTerms: readonly string[];
  };
  readonly patient: {
    readonly codeStatus: 'FULL' | 'DNR';
    readonly complexity: 'SIMPLE' | 'COMPLEX' | 'SCENARIO';
    readonly difficulty?: 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
    readonly ageMin?: number;
    readonly ageMax?: number;
    readonly sexConstraint?: 'M' | 'F';
    readonly complaint: string;
    readonly allergies: readonly string[];
    readonly symptomsInitial: readonly string[];
    readonly pastHistory: readonly string[];
    readonly bindPatientName: false;
  };
  readonly course: {
    readonly initialState: string;
    readonly states: readonly CasePackState[];
    readonly transitions: readonly CasePackTransition[];
  };
  readonly labs: readonly CasePackLabRow[];
  readonly radiology: readonly CasePackRadiology[];
  readonly treatment: {
    readonly oxygen: CasePackOxygen;
    readonly fluids: readonly CasePackFluid[];
    readonly antibiotics: CasePackAntibiotics;
  };
  readonly rounds: readonly CasePackRound[];
  readonly notesForMerge?: string;
}
