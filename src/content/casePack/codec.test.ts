import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANTIBIOTIC_CLASS_MAPPINGS, ANTIBIOTIC_DRUG_ENTRIES } from '../antibioticClasses';
import formularyData from '../data/formulary.json';
import orderCatalogData from '../data/order-catalog.json';
import resultsData from '../data/results.json';
import { createBlankCasePack } from './blankPack';
import {
  CASE_PACK_CSV_FILES,
  casePackFromCsvBundle,
  casePackFromJson,
  casePackToCsvBundle,
  casePackToJson,
} from './codec';
import {
  CODE_STATUS_OPTIONS,
  COMPLEXITY_OPTIONS,
  SCENARIO_DIFFICULTY_OPTIONS,
  WARD_OPTIONS,
  analytesForInvestigation,
  catalogIdForLegacyResultId,
  resolveResultIdForInvestigation,
} from './creatorLibrary';

const root = join(process.cwd(), 'content-review/case-pack');

describe('case pack codec', () => {
  it('round-trips blank pack through JSON', () => {
    const pack = createBlankCasePack('t1');
    const again = casePackFromJson(casePackToJson(pack));
    expect(again.caseId).toBe('t1');
    expect(again.patient.bindPatientName).toBe(false);
    expect(again.treatment.antibiotics.setting).toBe('inpatient_ward_non_severe');
  });

  it('loads repo case-pack CSV example and exports same filenames', () => {
    const bundle = Object.fromEntries(
      CASE_PACK_CSV_FILES.map((name) => [name, readFileSync(join(root, name), 'utf8')]),
    ) as Parameters<typeof casePackFromCsvBundle>[0];
    const pack = casePackFromCsvBundle(bundle);
    expect(pack.caseId).toBe('cap-ward-01');
    expect(pack.diagnosis.id).toBe('pneumonia');
    expect(pack.treatment.oxygen.deviceId).toBe('nc');
    expect(pack.treatment.antibiotics.regimens.length).toBeGreaterThanOrEqual(2);
    expect(pack.radiology[0]?.textReport).toMatch(/consolidation/i);
    const out = casePackToCsvBundle(pack);
    for (const name of CASE_PACK_CSV_FILES) {
      expect(out[name]).toContain('case_id');
      expect(out[name].startsWith('\uFEFF') || out[name].includes('cap-ward-01')).toBe(true);
    }
  });

  it('rejects SURG/AandE, LIMITED code status, and STANDARD complexity in JSON and CSV with file + line', () => {
    const pack = createBlankCasePack('bad-1');
    expect(() => casePackFromJson(JSON.stringify({ ...pack, wardCode: 'SURG' }))).toThrow(
      /無效病房代碼「SURG」/,
    );
    expect(() => casePackFromJson(JSON.stringify({ ...pack, wardCode: 'AandE' }))).toThrow(
      /無效病房代碼「AandE」/,
    );
    expect(() =>
      casePackFromJson(
        JSON.stringify({ ...pack, patient: { ...pack.patient, codeStatus: 'LIMITED' } }),
      ),
    ).toThrow(/FULL|DNR/);
    expect(() =>
      casePackFromJson(
        JSON.stringify({ ...pack, patient: { ...pack.patient, complexity: 'STANDARD' } }),
      ),
    ).toThrow(/SIMPLE|COMPLEX|SCENARIO/);

    const bundle = casePackToCsvBundle(pack);
    expect(() =>
      casePackFromCsvBundle({
        ...bundle,
        'case-pack-meta.csv': bundle['case-pack-meta.csv'].replace(',MED,', ',SURG,'),
      }),
    ).toThrow(/case-pack-meta\.csv 第 2 行/);

    expect(() =>
      casePackFromCsvBundle({
        ...bundle,
        'case-pack-meta.csv': bundle['case-pack-meta.csv'].replace(',FULL,', ',LIMITED,'),
      }),
    ).toThrow(/case-pack-meta\.csv 第 2 行/);
  });

  it('preserves complexity separately from difficulty and round-trips age/sex constraints', () => {
    const pack = {
      ...createBlankCasePack('diff-1'),
      patient: {
        ...createBlankCasePack('diff-1').patient,
        complexity: 'SIMPLE' as const,
        difficulty: 'ADVANCED' as const,
        ageMin: 60,
        ageMax: 80,
        sexConstraint: 'F' as const,
      },
    };
    const jsonBack = casePackFromJson(casePackToJson(pack));
    expect(jsonBack.patient.complexity).toBe('SIMPLE');
    expect(jsonBack.patient.difficulty).toBe('ADVANCED');
    expect(jsonBack.patient.ageMin).toBe(60);
    expect(jsonBack.patient.ageMax).toBe(80);
    expect(jsonBack.patient.sexConstraint).toBe('F');

    const csvBack = casePackFromCsvBundle(casePackToCsvBundle(pack));
    expect(csvBack.patient.complexity).toBe('SIMPLE');
    expect(csvBack.patient.difficulty).toBe('ADVANCED');
    expect(csvBack.patient.ageMin).toBe(60);
    expect(csvBack.patient.ageMax).toBe(80);
    expect(csvBack.patient.sexConstraint).toBe('F');

    expect(() =>
      casePackFromJson(
        JSON.stringify({
          ...pack,
          patient: { ...pack.patient, ageMin: 95, ageMax: 100 },
        }),
      ),
    ).toThrow(/交集/);
  });

  it('resolves investigations via order-catalog without prefix guessing and supports repeated investigations', () => {
    expect(resolveResultIdForInvestigation('lab.cbc')).toBe('res.cbc');
    expect(resolveResultIdForInvestigation('lab.rft')).toBe('res.rft');
    expect(resolveResultIdForInvestigation('lab.ue')).toBe('res.ue');
    expect(resolveResultIdForInvestigation('img.cxr')).toBe('res.cxr');
    expect(resolveResultIdForInvestigation('lab.unknown_xyz')).toBeNull();
    expect(catalogIdForLegacyResultId('res.cbc')).toBe('lab.cbc');

    const rftCatalog = (orderCatalogData as { id: string; aliases: string[]; resultId?: string }[]).find(
      (r) => r.id === 'lab.rft',
    );
    const ueCatalog = (orderCatalogData as { id: string; aliases: string[]; resultId?: string }[]).find(
      (r) => r.id === 'lab.ue',
    );
    expect(rftCatalog?.resultId).toBe('res.rft');
    expect(ueCatalog?.resultId).toBe('res.ue');
    const rftAliases = new Set((rftCatalog?.aliases ?? []).map((a) => a.toLowerCase()));
    for (const a of ueCatalog?.aliases ?? []) {
      expect(rftAliases.has(a.toLowerCase())).toBe(false);
    }

    const rftAnalytes = analytesForInvestigation('lab.rft').map((a) => a.id);
    const ueAnalytes = analytesForInvestigation('lab.ue').map((a) => a.id);
    expect(rftAnalytes).toEqual(['na', 'k', 'urea', 'creat']);
    expect(ueAnalytes).toEqual(['na', 'k', 'cl', 'hco3', 'urea']);
    expect((resultsData as { id: string }[]).some((r) => r.id === 'res.ue')).toBe(true);

    const base = createBlankCasePack('rep-1');
    const withRepeats = {
      ...base,
      labs: [
        {
          testRef: 'lab.cbc',
          resultId: 'res.cbc',
          required: true,
          stateKey: 'INITIAL',
          analyte: 'wbc',
          value: 15,
          unit: 'x10^9/L',
        },
        {
          testRef: 'lab.cbc',
          resultId: 'res.cbc',
          required: true,
          stateKey: 'WORSE',
          analyte: 'wbc',
          value: 22,
          unit: 'x10^9/L',
        },
        {
          testRef: 'lab.ue',
          resultId: 'res.ue',
          required: false,
          stateKey: 'INITIAL',
          analyte: 'cl',
          value: 102,
          unit: 'mmol/L',
        },
      ],
    };
    const roundTrip = casePackFromCsvBundle(casePackToCsvBundle(withRepeats));
    expect(roundTrip.labs).toHaveLength(3);
    expect(roundTrip.labs[0]?.value).toBe(15);
    expect(roundTrip.labs[1]?.value).toBe(22);
    expect(roundTrip.labs[2]?.resultId).toBe('res.ue');
  });

  it('normalizes Hartmann aliases to lactated_ringer and oxygen targets/humidification/v31', () => {
    const base = createBlankCasePack('norm-1');
    const jsonIn = {
      ...base,
      treatment: {
        ...base.treatment,
        oxygen: {
          ...base.treatment.oxygen,
          deviceId: 'venturi',
          spo2TargetId: 'copd',
          humidificationId: 'cold',
          venturiOptionId: 'v31',
        },
        fluids: [
          {
            solutionRef: "Hartmann's",
            route: 'IV',
            volumeMl: 500,
            frequencyOrBolus: 'bolus',
            displayLine: 'Hartmann 500 mL IV bolus',
            attainmentKey: 'fluid_complete' as const,
          },
        ],
      },
    };
    const parsed = casePackFromJson(JSON.stringify(jsonIn));
    expect(parsed.treatment.oxygen.spo2TargetId).toBe('copd_88_92');
    expect(parsed.treatment.oxygen.humidificationId).toBe('bubble');
    expect(parsed.treatment.oxygen.venturiOptionId).toBe('v31');
    expect(parsed.treatment.fluids[0]?.solutionRef).toBe('lactated_ringer');

    const bundle = casePackToCsvBundle(base);
    bundle['case-pack-fluids.csv'] =
      `${bundle['case-pack-fluids.csv'].trimEnd()}\nnorm-1,hartmanns,IV,500,bolus,Hartmann 500 mL,fluid_complete\n`;
    const fromCsv = casePackFromCsvBundle(bundle);
    expect(fromCsv.treatment.fluids[0]?.solutionRef).toBe('lactated_ringer');
  });

  it('keeps creator options aligned and marks 6 new antibiotics + class mappings as pending clinical review', () => {
    expect(CODE_STATUS_OPTIONS.map((o) => o.id)).toEqual(['FULL', 'DNR']);
    expect(COMPLEXITY_OPTIONS.map((o) => o.id)).toEqual(['SIMPLE', 'COMPLEX', 'SCENARIO']);
    expect(SCENARIO_DIFFICULTY_OPTIONS.map((o) => o.id)).toEqual([
      'BASIC',
      'INTERMEDIATE',
      'ADVANCED',
    ]);
    expect(WARD_OPTIONS.filter((w) => w.isOpen).map((w) => w.id)).toEqual(['MED', 'SRG']);
    expect(WARD_OPTIONS.some((w) => w.id === 'AED' && !w.isOpen && w.label.includes('尚未開放'))).toBe(
      true,
    );

    const missing6 = [
      'cefotaxime',
      'doxycycline',
      'azithromycin',
      'clarithromycin',
      'levofloxacin',
      'moxifloxacin',
    ];
    for (const id of missing6) {
      const form = (formularyData as { id: string; typicalDose: unknown; reviewStatus: string }[]).find(
        (f) => f.id === id,
      );
      expect(form?.typicalDose, id).toBeNull();
      expect(form?.reviewStatus, id).toBe('PENDING_CLINICAL_REVIEW');
    }
    expect(ANTIBIOTIC_DRUG_ENTRIES.every((e) => !e.treatmentDrugId.includes('-eye'))).toBe(true);
    for (const m of ANTIBIOTIC_CLASS_MAPPINGS) {
      expect(m.assumeInterchangeable).toBe(false);
      expect(m.active).toBe(false);
      expect(m.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');
    }
  });
});
