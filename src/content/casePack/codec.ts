import { WARD_CODES, isWardCode } from '../wards';
import { createBlankCasePack } from './blankPack';
import {
  VENTURI_OPTIONS,
  catalogIdForLegacyResultId,
  investigationByCatalogId,
  normalizeFluidSolutionRef,
  normalizeHumidificationId,
  normalizeOxygenTargetId,
} from './creatorLibrary';
import { joinPipe, parseCsvRecords, splitPipe, toCsv } from './csvText';
import { CASE_PACK_VERSION, type CasePack, type CasePackAbxRegimen } from './types';

const VALID_CODE_STATUS = new Set(['FULL', 'DNR']);
const VALID_COMPLEXITY = new Set(['SIMPLE', 'COMPLEX', 'SCENARIO']);
const VALID_DIFFICULTY = new Set(['BASIC', 'INTERMEDIATE', 'ADVANCED']);
const VALID_VENTURI_IDS = new Set(VENTURI_OPTIONS.map((v) => v.id));
const DEFAULT_ADULT_AGE_MIN = 18;
const DEFAULT_ADULT_AGE_MAX = 90;

function validateCodeStatus(raw: string, sourceLabel: string): 'FULL' | 'DNR' {
  const val = raw.trim();
  if (!VALID_CODE_STATUS.has(val)) {
    throw new Error(
      `${sourceLabel}：無效 code_status「${val || '(空)'}」，只允許 FULL 或 DNR（已移除 LIMITED/DNACPR）`,
    );
  }
  return val as 'FULL' | 'DNR';
}

function validateComplexity(raw: string, sourceLabel: string): 'SIMPLE' | 'COMPLEX' | 'SCENARIO' {
  const val = raw.trim();
  if (!VALID_COMPLEXITY.has(val)) {
    throw new Error(
      `${sourceLabel}：無效 complexity「${val || '(空)'}」，只允許 SIMPLE / COMPLEX / SCENARIO`,
    );
  }
  return val as 'SIMPLE' | 'COMPLEX' | 'SCENARIO';
}

function validateDifficulty(
  raw: string | undefined,
  sourceLabel: string,
): 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' | undefined {
  if (raw == null || raw.trim() === '') return undefined;
  const val = raw.trim();
  if (!VALID_DIFFICULTY.has(val)) {
    throw new Error(
      `${sourceLabel}：無效 difficulty「${val}」，只允許 BASIC / INTERMEDIATE / ADVANCED`,
    );
  }
  return val as 'BASIC' | 'INTERMEDIATE' | 'ADVANCED';
}

function validateWard(raw: string, sourceLabel: string): string {
  const val = raw.trim();
  if (!isWardCode(val)) {
    throw new Error(
      `${sourceLabel}：無效病房代碼「${val || '(空)'}」，必須為 wards.ts 定義之病房（例：${WARD_CODES.slice(0, 6).join(', ')}...）`,
    );
  }
  return val;
}

function validateDemographicConstraints(
  rawAgeMin: unknown,
  rawAgeMax: unknown,
  rawSex: unknown,
  sourceLabel: string,
): { ageMin?: number; ageMax?: number; sexConstraint?: 'M' | 'F' } {
  const parseAgeBound = (val: unknown, field: string): number | undefined => {
    if (val === undefined || val === null || val === '') return undefined;
    const rawStr = typeof val === 'number' || typeof val === 'string' ? String(val).trim() : '';
    const n = typeof val === 'number' ? val : rawStr === '' ? Number.NaN : Number(rawStr);
    if (!Number.isInteger(n) || n < 0 || n > 120) {
      const display = typeof val === 'number' || typeof val === 'string' ? String(val) : typeof val;
      throw new Error(`${sourceLabel}：${field} 必須為 0 至 120 之間的整數，收到「${display}」`);
    }
    return n;
  };
  const ageMin = parseAgeBound(rawAgeMin, 'age_min');
  const ageMax = parseAgeBound(rawAgeMax, 'age_max');
  if (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax) {
    throw new Error(`${sourceLabel}：age_min（${ageMin}）不可大於 age_max（${ageMax}）`);
  }
  const effMin = Math.max(DEFAULT_ADULT_AGE_MIN, ageMin ?? DEFAULT_ADULT_AGE_MIN);
  const effMax = Math.min(DEFAULT_ADULT_AGE_MAX, ageMax ?? DEFAULT_ADULT_AGE_MAX);
  if (effMin > effMax) {
    throw new Error(
      `${sourceLabel}：年齡限制 [${ageMin ?? '-'}, ${ageMax ?? '-'}] 與預設成年病人範圍 [${DEFAULT_ADULT_AGE_MIN}, ${DEFAULT_ADULT_AGE_MAX}] 無交集`,
    );
  }
  let sexConstraint: 'M' | 'F' | undefined;
  if (rawSex !== undefined && rawSex !== null) {
    const s = typeof rawSex === 'string' ? rawSex.trim() : '';
    if (s !== '' && s !== 'M' && s !== 'F') {
      throw new Error(`${sourceLabel}：sex_constraint 只允許 M 或 F，收到「${s}」`);
    }
    if (typeof rawSex !== 'string') {
      throw new Error(`${sourceLabel}：sex_constraint 只允許 M 或 F`);
    }
    if (s === 'M' || s === 'F') sexConstraint = s;
  }
  return {
    ...(ageMin !== undefined ? { ageMin } : {}),
    ...(ageMax !== undefined ? { ageMax } : {}),
    ...(sexConstraint !== undefined ? { sexConstraint } : {}),
  };
}

function resolveLabRef(rawRef: string, sourceLabel: string): { testRef: string; resultId: string } {
  const trimmed = rawRef.trim();
  const direct = investigationByCatalogId(trimmed);
  if (direct) return { testRef: direct.catalogId, resultId: direct.resultId };
  const migrated = catalogIdForLegacyResultId(trimmed);
  if (migrated) {
    const meta = investigationByCatalogId(migrated);
    if (meta) return { testRef: meta.catalogId, resultId: meta.resultId };
  }
  throw new Error(
    `${sourceLabel}：未知檢驗項目「${trimmed || '(空)'}」（須為 order-catalog.json 內有效檢查 ID）`,
  );
}

function resolveRadiologyRef(
  rawRef: string,
  sourceLabel: string,
): { studyRef: string; resultId: string } {
  const trimmed = rawRef.trim();
  const direct = investigationByCatalogId(trimmed);
  if (direct) return { studyRef: direct.catalogId, resultId: direct.resultId };
  const migrated = catalogIdForLegacyResultId(trimmed);
  if (migrated) {
    const meta = investigationByCatalogId(migrated);
    if (meta) return { studyRef: meta.catalogId, resultId: meta.resultId };
  }
  throw new Error(
    `${sourceLabel}：未知影像檢查「${trimmed || '(空)'}」（須為 order-catalog.json 內有效檢查 ID）`,
  );
}

export const CASE_PACK_CSV_FILES = [
  'case-pack-meta.csv',
  'case-pack-states.csv',
  'case-pack-transitions.csv',
  'case-pack-labs.csv',
  'case-pack-radiology.csv',
  'case-pack-oxygen.csv',
  'case-pack-fluids.csv',
  'case-pack-abx-regimens.csv',
  'case-pack-rounds.csv',
] as const;

export type CasePackCsvBundle = Record<(typeof CASE_PACK_CSV_FILES)[number], string>;

function num(value: string | undefined): number | null {
  if (value == null || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** CSV 欄位；缺欄或空字串時回傳 fallback。 */
function cell(row: Record<string, string>, key: string, fallback = ''): string {
  const value = row[key];
  if (value == null || value === '') return fallback;
  return value;
}

function band(id: string) {
  return { bandId: id };
}

function optString(value: string): string | undefined {
  return value === '' ? undefined : value;
}

/** 由病例包產出 CSV 套件（Excel 相容）。 */
export function casePackToCsvBundle(pack: CasePack): CasePackCsvBundle {
  const id = pack.caseId;
  const meta = toCsv(
    [
      'case_id',
      'ward_code',
      'diagnosis_id',
      'name_zh',
      'name_en',
      'search_terms',
      'code_status',
      'complexity',
      'complaint',
      'allergies',
      'symptoms_initial',
      'past_history',
      'review_status',
      'note',
      'age_min',
      'age_max',
      'sex_constraint',
      'difficulty',
    ],
    [
      [
        id,
        pack.wardCode,
        pack.diagnosis.id,
        pack.diagnosis.nameZh,
        pack.diagnosis.nameEn,
        joinPipe(pack.diagnosis.searchTerms),
        pack.patient.codeStatus,
        pack.patient.complexity,
        pack.patient.complaint,
        joinPipe(pack.patient.allergies),
        joinPipe(pack.patient.symptomsInitial),
        joinPipe(pack.patient.pastHistory),
        pack.reviewStatus,
        pack.notesForMerge ?? '',
        pack.patient.ageMin == null ? '' : String(pack.patient.ageMin),
        pack.patient.ageMax == null ? '' : String(pack.patient.ageMax),
        pack.patient.sexConstraint ?? '',
        pack.patient.difficulty ?? '',
      ],
    ],
  );

  const states = toCsv(
    [
      'case_id',
      'state_key',
      'label_zh',
      'is_initial',
      'symptoms',
      'hr_band',
      'sbp_band',
      'dbp_band',
      'spo2_band',
      'rr_band',
      'temp_band',
      'rhythm',
      'consciousness',
      'pain_0_10',
      'note',
    ],
    pack.course.states.map((s) => [
      id,
      s.key,
      s.labelZh,
      s.key === pack.course.initialState ? 'true' : 'false',
      joinPipe(s.symptoms),
      s.vitals.hr.bandId,
      s.vitals.sbp.bandId,
      s.vitals.dbp.bandId,
      s.vitals.spo2.bandId,
      s.vitals.rr.bandId,
      s.vitals.temp.bandId,
      s.rhythm ?? '',
      s.consciousness ?? '',
      s.pain0to10 == null ? '' : String(s.pain0to10),
      '',
    ]),
  );

  const transitions = toCsv(
    [
      'case_id',
      'from_state',
      'to_state',
      'plain_rule_zh',
      'require_all_keys',
      'fail_if_missing_any',
      'window_hours',
      'window_minutes',
      'note',
    ],
    pack.course.transitions.map((t) => [
      id,
      t.from,
      t.to,
      t.plainRuleZh,
      joinPipe(t.requireTreatmentAll),
      joinPipe(t.failIfMissingAny),
      t.windowHours == null ? '' : String(t.windowHours),
      t.windowMinutes == null ? '' : String(t.windowMinutes),
      '',
    ]),
  );

  const labs = toCsv(
    ['case_id', 'test_ref', 'required', 'state_key', 'analyte', 'band_id', 'value', 'unit', 'note'],
    pack.labs.map((l) => [
      id,
      l.testRef,
      l.required ? 'true' : 'false',
      l.stateKey,
      l.analyte,
      l.bandId ?? '',
      l.value == null ? '' : String(l.value),
      l.unit ?? '',
      '',
    ]),
  );

  const radiology = toCsv(
    ['case_id', 'study_ref', 'required', 'state_key', 'text_report', 'note'],
    pack.radiology.map((r) => [
      id,
      r.studyRef,
      r.required ? 'true' : 'false',
      r.stateKey,
      r.textReport,
      '',
    ]),
  );

  const ox = pack.treatment.oxygen;
  const oxygen = toCsv(
    [
      'case_id',
      'device_id',
      'flow_l_min',
      'fio2_pct',
      'venturi_option_id',
      'peep_cmh2o',
      'spo2_target_id',
      'humidification_id',
      'attainment_key',
      'note',
    ],
    [
      [
        id,
        ox.deviceId,
        ox.flowLmin == null ? '' : String(ox.flowLmin),
        ox.fio2Pct == null ? '' : String(ox.fio2Pct),
        ox.venturiOptionId ?? '',
        ox.peepCmh2o == null ? '' : String(ox.peepCmh2o),
        ox.spo2TargetId,
        ox.humidificationId ?? '',
        ox.attainmentKey,
        '',
      ],
    ],
  );

  const fluids = toCsv(
    [
      'case_id',
      'solution_ref',
      'route',
      'volume_ml',
      'frequency_or_bolus',
      'display_line',
      'attainment_key',
      'note',
    ],
    pack.treatment.fluids.map((f) => [
      id,
      normalizeFluidSolutionRef(f.solutionRef),
      f.route,
      String(f.volumeMl),
      f.frequencyOrBolus,
      f.displayLine,
      f.attainmentKey,
      '',
    ]),
  );

  const abxRows: string[][] = [];
  const abx = pack.treatment.antibiotics;
  for (const regimen of abx.regimens) {
    for (const part of regimen.parts) {
      abxRows.push([
        id,
        abx.setting,
        regimen.id,
        regimen.labelZh,
        String(part.partIndex),
        joinPipe(part.anyOfDrugOrClassRefs),
        abx.match,
        abx.attainmentKey,
        abx.allergyDoNotBlock ? 'true' : 'false',
        joinPipe(abx.allergyPenicillinClasses),
        abx.windowHours == null ? '' : String(abx.windowHours),
        '',
      ]);
    }
  }
  const abxCsv = toCsv(
    [
      'case_id',
      'setting',
      'regimen_id',
      'regimen_label_zh',
      'part_index',
      'any_of_drug_or_class_refs',
      'match_mode',
      'attainment_key',
      'allergy_do_not_block',
      'allergy_penicillin_classes',
      'window_hours',
      'note',
    ],
    abxRows,
  );

  const rounds = toCsv(
    ['case_id', 'category', 'question_zh', 'key_fact_chips', 'hint_chips', 'review_status', 'note'],
    pack.rounds.map((r) => [
      id,
      r.category,
      r.questionZh,
      joinPipe(r.keyFactChips),
      joinPipe(r.hintChips),
      pack.reviewStatus,
      '',
    ]),
  );

  return {
    'case-pack-meta.csv': meta,
    'case-pack-states.csv': states,
    'case-pack-transitions.csv': transitions,
    'case-pack-labs.csv': labs,
    'case-pack-radiology.csv': radiology,
    'case-pack-oxygen.csv': oxygen,
    'case-pack-fluids.csv': fluids,
    'case-pack-abx-regimens.csv': abxCsv,
    'case-pack-rounds.csv': rounds,
  };
}

/**
 * 由 CSV 套件組回病例包。缺檔時用空白骨架補；要求 meta 至少有一行。
 */
export function casePackFromCsvBundle(files: Partial<CasePackCsvBundle>): CasePack {
  const metaRows = parseCsvRecords(files['case-pack-meta.csv'] ?? '');
  const meta = metaRows[0];
  if (!meta) {
    throw new Error('case-pack-meta.csv 缺少資料列');
  }
  const base = createBlankCasePack(cell(meta, 'case_id', 'imported-case'));
  const caseId = cell(meta, 'case_id', base.caseId);

  const stateRows = parseCsvRecords(files['case-pack-states.csv'] ?? '').filter(
    (r) => cell(r, 'case_id') === caseId,
  );
  const initialRow = stateRows.find((r) => cell(r, 'is_initial') === 'true') ?? stateRows[0];
  const initial = initialRow ? cell(initialRow, 'state_key', 'INITIAL') : 'INITIAL';

  const states =
    stateRows.length === 0
      ? base.course.states
      : stateRows.map((r) => {
          const rhythm = optString(cell(r, 'rhythm'));
          const consciousness = optString(cell(r, 'consciousness'));
          const pain0to10 = num(cell(r, 'pain_0_10'));
          return {
            key: cell(r, 'state_key'),
            labelZh: cell(r, 'label_zh'),
            symptoms: splitPipe(cell(r, 'symptoms')),
            vitals: {
              hr: band(cell(r, 'hr_band')),
              sbp: band(cell(r, 'sbp_band')),
              dbp: band(cell(r, 'dbp_band')),
              spo2: band(cell(r, 'spo2_band')),
              rr: band(cell(r, 'rr_band')),
              temp: band(cell(r, 'temp_band')),
            },
            ...(rhythm ? { rhythm } : {}),
            ...(consciousness ? { consciousness } : {}),
            ...(pain0to10 !== null ? { pain0to10 } : {}),
          };
        });

  const transitions = parseCsvRecords(files['case-pack-transitions.csv'] ?? '')
    .filter((r) => cell(r, 'case_id') === caseId)
    .map((r) => {
      const windowHours = num(cell(r, 'window_hours'));
      const windowMinutes = num(cell(r, 'window_minutes'));
      return {
        from: cell(r, 'from_state'),
        to: cell(r, 'to_state'),
        plainRuleZh: cell(r, 'plain_rule_zh'),
        requireTreatmentAll: splitPipe(cell(r, 'require_all_keys')),
        failIfMissingAny: splitPipe(cell(r, 'fail_if_missing_any')),
        ...(windowHours !== null ? { windowHours } : {}),
        ...(windowMinutes !== null ? { windowMinutes } : {}),
      };
    });

  const labs = parseCsvRecords(files['case-pack-labs.csv'] ?? '')
    .map((r, idx) => ({ r, line: idx + 2 }))
    .filter(({ r }) => cell(r, 'case_id') === caseId)
    .map(({ r, line }) => {
      const resolved = resolveLabRef(cell(r, 'test_ref'), `case-pack-labs.csv 第 ${line} 行`);
      const bandId = optString(cell(r, 'band_id'));
      const value = num(cell(r, 'value'));
      const unit = optString(cell(r, 'unit'));
      return {
        testRef: resolved.testRef,
        resultId: resolved.resultId,
        required: cell(r, 'required') === 'true',
        stateKey: cell(r, 'state_key'),
        analyte: cell(r, 'analyte'),
        ...(bandId ? { bandId } : {}),
        ...(value !== null ? { value } : {}),
        ...(unit ? { unit } : {}),
      };
    });

  const radiology = parseCsvRecords(files['case-pack-radiology.csv'] ?? '')
    .map((r, idx) => ({ r, line: idx + 2 }))
    .filter(({ r }) => cell(r, 'case_id') === caseId)
    .map(({ r, line }) => {
      const resolved = resolveRadiologyRef(
        cell(r, 'study_ref'),
        `case-pack-radiology.csv 第 ${line} 行`,
      );
      return {
        studyRef: resolved.studyRef,
        resultId: resolved.resultId,
        required: cell(r, 'required') === 'true',
        stateKey: cell(r, 'state_key'),
        textReport: cell(r, 'text_report'),
      };
    });

  const oxEntry = parseCsvRecords(files['case-pack-oxygen.csv'] ?? '')
    .map((r, idx) => ({ r, line: idx + 2 }))
    .find(({ r }) => cell(r, 'case_id') === caseId);
  const oxygen = oxEntry
    ? (() => {
        const { r: oxRow, line } = oxEntry;
        const oxSrc = `case-pack-oxygen.csv 第 ${line} 行`;
        const flowLmin = num(cell(oxRow, 'flow_l_min'));
        const fio2Pct = num(cell(oxRow, 'fio2_pct'));
        const venturiOptionId = optString(cell(oxRow, 'venturi_option_id'));
        if (venturiOptionId && !VALID_VENTURI_IDS.has(venturiOptionId)) {
          throw new Error(`${oxSrc}：無效 venturi_option_id「${venturiOptionId}」`);
        }
        const peepCmh2o = num(cell(oxRow, 'peep_cmh2o'));
        const rawTarget = cell(oxRow, 'spo2_target_id');
        const spo2TargetId = normalizeOxygenTargetId(rawTarget);
        if (!spo2TargetId) {
          throw new Error(`${oxSrc}：無效 spo2_target_id「${rawTarget || '(空)'}」`);
        }
        const rawHumid = optString(cell(oxRow, 'humidification_id'));
        const humidificationId = rawHumid ? normalizeHumidificationId(rawHumid) : undefined;
        if (rawHumid && !humidificationId) {
          throw new Error(`${oxSrc}：無效 humidification_id「${rawHumid}」`);
        }
        return {
          deviceId: cell(oxRow, 'device_id'),
          spo2TargetId,
          attainmentKey: cell(oxRow, 'attainment_key', 'oxygen_complete'),
          ...(flowLmin !== null ? { flowLmin } : {}),
          ...(fio2Pct !== null ? { fio2Pct } : {}),
          ...(venturiOptionId ? { venturiOptionId } : {}),
          ...(peepCmh2o !== null ? { peepCmh2o } : {}),
          ...(humidificationId ? { humidificationId } : {}),
        };
      })()
    : base.treatment.oxygen;

  const fluids = parseCsvRecords(files['case-pack-fluids.csv'] ?? '')
    .filter((r) => cell(r, 'case_id') === caseId)
    .map((r) => ({
      solutionRef: normalizeFluidSolutionRef(cell(r, 'solution_ref')),
      route: cell(r, 'route'),
      volumeMl: num(cell(r, 'volume_ml')) ?? 0,
      frequencyOrBolus: cell(r, 'frequency_or_bolus'),
      displayLine: cell(r, 'display_line'),
      attainmentKey: cell(r, 'attainment_key', 'fluid_complete'),
    }));

  const abxRaw = parseCsvRecords(files['case-pack-abx-regimens.csv'] ?? '').filter(
    (r) => cell(r, 'case_id') === caseId,
  );
  const regimenMap = new Map<string, CasePackAbxRegimen>();
  for (const r of abxRaw) {
    const regimenId = cell(r, 'regimen_id');
    const existing = regimenMap.get(regimenId);
    const part = {
      partIndex: num(cell(r, 'part_index')) ?? 1,
      anyOfDrugOrClassRefs: splitPipe(cell(r, 'any_of_drug_or_class_refs')),
    };
    if (existing) {
      regimenMap.set(regimenId, {
        ...existing,
        parts: [...existing.parts, part],
      });
    } else {
      regimenMap.set(regimenId, {
        id: regimenId,
        labelZh: cell(r, 'regimen_label_zh'),
        parts: [part],
      });
    }
  }
  const firstAbx = abxRaw[0];
  const abxWindowHours = firstAbx ? num(cell(firstAbx, 'window_hours')) : null;
  const antibiotics = {
    setting: 'inpatient_ward_non_severe' as const,
    attainmentKey: firstAbx
      ? cell(firstAbx, 'attainment_key', 'abx_ward_regimen')
      : 'abx_ward_regimen',
    match: 'ANY_REGIMEN' as const,
    regimens: [...regimenMap.values()],
    allergyDoNotBlock: firstAbx ? cell(firstAbx, 'allergy_do_not_block') !== 'false' : true,
    allergyPenicillinClasses: splitPipe(
      firstAbx ? cell(firstAbx, 'allergy_penicillin_classes', 'penicillin') : 'penicillin',
    ),
    ...(abxWindowHours !== null ? { windowHours: abxWindowHours } : {}),
  };

  const rounds = parseCsvRecords(files['case-pack-rounds.csv'] ?? '')
    .filter((r) => cell(r, 'case_id') === caseId)
    .map((r) => ({
      category: cell(r, 'category') as 'HISTORY' | 'PATHOLOGY' | 'PHARMACOLOGY',
      questionZh: cell(r, 'question_zh'),
      keyFactChips: splitPipe(cell(r, 'key_fact_chips')),
      hintChips: splitPipe(cell(r, 'hint_chips')),
    }));

  const metaSource = 'case-pack-meta.csv 第 2 行';
  const wardCode = validateWard(cell(meta, 'ward_code'), metaSource);
  const codeStatus = validateCodeStatus(cell(meta, 'code_status'), metaSource);
  const complexity = validateComplexity(cell(meta, 'complexity'), metaSource);
  const difficulty = validateDifficulty(meta.difficulty, metaSource);
  const demoConstraints = validateDemographicConstraints(
    meta.age_min,
    meta.age_max,
    meta.sex_constraint,
    metaSource,
  );
  const notesForMerge = cell(meta, 'note');

  return {
    packVersion: CASE_PACK_VERSION,
    reviewStatus: cell(meta, 'review_status', 'DRAFT'),
    caseId,
    wardCode,
    diagnosis: {
      id: cell(meta, 'diagnosis_id'),
      nameZh: cell(meta, 'name_zh'),
      nameEn: cell(meta, 'name_en'),
      searchTerms: splitPipe(cell(meta, 'search_terms')),
    },
    patient: {
      codeStatus,
      complexity,
      ...(difficulty ? { difficulty } : {}),
      ...demoConstraints,
      complaint: cell(meta, 'complaint'),
      allergies: splitPipe(cell(meta, 'allergies')),
      symptomsInitial: splitPipe(cell(meta, 'symptoms_initial')),
      pastHistory: splitPipe(cell(meta, 'past_history')),
      bindPatientName: false,
    },
    course: {
      initialState: initial,
      states,
      transitions,
    },
    labs,
    radiology,
    treatment: {
      oxygen,
      fluids,
      antibiotics,
    },
    rounds: rounds.length > 0 ? rounds : base.rounds,
    ...(notesForMerge ? { notesForMerge } : {}),
  };
}

export function casePackToJson(pack: CasePack): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}

/** 舊版 JSON 可能仍有 patient.age／sex；而家由遊戲隨機抽，讀入時丟棄。 */
function stripLegacyDemographics(
  patient: CasePack['patient'] | undefined,
): CasePack['patient'] | undefined {
  if (!patient) return undefined;
  const copy: Record<string, unknown> = { ...patient };
  delete copy.age;
  delete copy.sex;
  return copy as unknown as CasePack['patient'];
}

function strField(obj: Record<string, unknown>, key: string): string {
  const val = obj[key];
  return typeof val === 'string' ? val : '';
}

export function casePackFromJson(text: string): CasePack {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('不支援嘅 packVersion：missing');
  }
  const record = raw as Record<string, unknown>;
  const packVersion = record.packVersion;
  if (typeof packVersion !== 'number' || packVersion !== CASE_PACK_VERSION) {
    throw new Error(
      `不支援嘅 packVersion：${typeof packVersion === 'number' || typeof packVersion === 'string' ? String(packVersion) : 'missing'}`,
    );
  }
  const typed = raw as CasePack;
  const caseIdStr = typeof record.caseId === 'string' ? record.caseId : 'unknown';
  const srcLabel = `JSON (${caseIdStr})`;
  const wardCode = validateWard(strField(record, 'wardCode'), srcLabel);
  const rawPatient =
    typeof record.patient === 'object' && record.patient !== null
      ? (record.patient as Record<string, unknown>)
      : undefined;
  const cleanedPatient = stripLegacyDemographics(rawPatient as CasePack['patient'] | undefined);
  const codeStatus = validateCodeStatus(
    rawPatient ? strField(rawPatient, 'codeStatus') : '',
    srcLabel,
  );
  const complexity = validateComplexity(
    rawPatient ? strField(rawPatient, 'complexity') : '',
    srcLabel,
  );
  const rawDiff = rawPatient?.difficulty;
  const difficulty = validateDifficulty(
    typeof rawDiff === 'string' ? rawDiff : undefined,
    srcLabel,
  );
  const demoConstraints = validateDemographicConstraints(
    rawPatient?.ageMin,
    rawPatient?.ageMax,
    rawPatient?.sexConstraint,
    srcLabel,
  );

  const rawLabs = Array.isArray(record.labs) ? (record.labs as CasePack['labs']) : [];
  const labs = rawLabs.map((l, idx) => {
    const lRec = l as unknown as Record<string, unknown>;
    const resolved = resolveLabRef(strField(lRec, 'testRef'), `${srcLabel} labs[${idx}]`);
    return {
      ...l,
      testRef: resolved.testRef,
      resultId: resolved.resultId,
    };
  });

  const rawRad = Array.isArray(record.radiology) ? (record.radiology as CasePack['radiology']) : [];
  const radiology = rawRad.map((r, idx) => {
    const rRec = r as unknown as Record<string, unknown>;
    const resolved = resolveRadiologyRef(
      strField(rRec, 'studyRef'),
      `${srcLabel} radiology[${idx}]`,
    );
    return {
      ...r,
      studyRef: resolved.studyRef,
      resultId: resolved.resultId,
    };
  });

  const rawTreatment =
    typeof record.treatment === 'object' && record.treatment !== null
      ? (record.treatment as Record<string, unknown>)
      : undefined;
  const rawOx =
    rawTreatment && typeof rawTreatment.oxygen === 'object' && rawTreatment.oxygen !== null
      ? (rawTreatment.oxygen as Record<string, unknown>)
      : undefined;
  const spo2TargetRaw = rawOx ? strField(rawOx, 'spo2TargetId') : '';
  const spo2TargetId = rawOx ? normalizeOxygenTargetId(spo2TargetRaw) : null;
  if (rawOx && !spo2TargetId) {
    throw new Error(`${srcLabel}：無效 spo2TargetId「${spo2TargetRaw}」`);
  }
  const humidRaw = rawOx ? strField(rawOx, 'humidificationId') : '';
  const humidificationId = humidRaw !== '' ? normalizeHumidificationId(humidRaw) : undefined;
  if (humidRaw !== '' && !humidificationId) {
    throw new Error(`${srcLabel}：無效 humidificationId「${humidRaw}」`);
  }
  const venturiRaw = rawOx ? strField(rawOx, 'venturiOptionId') : '';
  if (venturiRaw !== '' && !VALID_VENTURI_IDS.has(venturiRaw)) {
    throw new Error(`${srcLabel}：無效 venturiOptionId「${venturiRaw}」`);
  }

  const rawFluids =
    rawTreatment && Array.isArray(rawTreatment.fluids)
      ? (rawTreatment.fluids as CasePack['treatment']['fluids'])
      : [];
  const fluids = rawFluids.map((f) => {
    const fRec = f as unknown as Record<string, unknown>;
    return {
      ...f,
      solutionRef: normalizeFluidSolutionRef(strField(fRec, 'solutionRef')),
    };
  });

  const fallbackOxygen = createBlankCasePack(caseIdStr).treatment.oxygen;
  const normalizedOxygen: CasePack['treatment']['oxygen'] =
    rawOx && spo2TargetId
      ? {
          ...typed.treatment.oxygen,
          spo2TargetId,
          ...(humidificationId ? { humidificationId } : {}),
        }
      : fallbackOxygen;

  // Schema 強制：姓名唔綁 case；舊檔若唔符就覆寫。
  return {
    ...typed,
    packVersion: CASE_PACK_VERSION,
    wardCode,
    labs,
    radiology,
    treatment: {
      ...typed.treatment,
      oxygen: normalizedOxygen,
      fluids,
    },
    patient: {
      ...(cleanedPatient ?? {
        complaint: '',
        allergies: [],
        symptomsInitial: [],
        pastHistory: [],
      }),
      codeStatus,
      complexity,
      ...(difficulty ? { difficulty } : {}),
      ...demoConstraints,
      bindPatientName: false,
    },
  };
}
