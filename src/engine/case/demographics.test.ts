import { describe, expect, it } from 'vitest';
import { testConfig } from '../test/helpers';
import { filterWardTemplatesWithReport, matchTemplatesForPatient } from '../ward/generate';
import {
  fitsDemographicConstraint,
  hasDemographicIntersection,
  pickAllergies,
  pickDemographics,
} from './demographics';
import type { CaseTemplateRow } from './tables';

const config = testConfig;
const { ageMin, ageMax } = config.patient.demographics;

describe('pickDemographics（遊戲隨機抽性別同年齡）', () => {
  it('同 seed 同病人 id ＝ 必定相同', () => {
    expect(pickDemographics('s1', 'p1', config)).toEqual(pickDemographics('s1', 'p1', config));
  });

  it('年齡永遠喺 content config 嘅範圍內', () => {
    for (let i = 0; i < 500; i += 1) {
      const { age } = pickDemographics(`seed-${String(i)}`, 'p1', config);
      expect(age).toBeGreaterThanOrEqual(ageMin);
      expect(age).toBeLessThanOrEqual(ageMax);
    }
  });

  it('唔同病人（同一 seed）會得到唔同人口資料，唔會全部一樣', () => {
    const drawn = new Set<string>();
    for (let i = 1; i <= 8; i += 1) {
      const d = pickDemographics('ward', `p${String(i)}`, config);
      drawn.add(`${d.sex}${String(d.age)}`);
    }
    expect(drawn.size).toBeGreaterThan(1);
  });

  it('女性比例大致跟 femaleShare（抽 1000 次）', () => {
    let female = 0;
    const n = 1000;
    for (let i = 0; i < n; i += 1) {
      if (pickDemographics(`share-${String(i)}`, 'p1', config).sex === 'F') female += 1;
    }
    expect(female / n).toBeGreaterThan(0.4);
    expect(female / n).toBeLessThan(0.6);
  });

  it('femaleShare 為 0 或 1 時一定係指定性別', () => {
    const allMale = {
      ...config,
      patient: {
        ...config.patient,
        demographics: { ...config.patient.demographics, femaleShare: 0 },
      },
    };
    const allFemale = {
      ...config,
      patient: {
        ...config.patient,
        demographics: { ...config.patient.demographics, femaleShare: 1 },
      },
    };
    for (let i = 0; i < 50; i += 1) {
      expect(pickDemographics(`x${String(i)}`, 'p1', allMale).sex).toBe('M');
      expect(pickDemographics(`x${String(i)}`, 'p1', allFemale).sex).toBe('F');
    }
  });

  it('無約束時同舊版輸出完全相同；有年齡／性別限制時嚴格遵守，空交集報錯而不靜靜放寬', () => {
    const baseline = pickDemographics('compat-seed', 'p2', config);
    expect(pickDemographics('compat-seed', 'p2', config, {})).toEqual(baseline);

    for (let i = 0; i < 100; i += 1) {
      const d = pickDemographics(`bounded-${String(i)}`, 'p1', config, {
        ageMin: 65,
        ageMax: 75,
        sexConstraint: 'F',
      });
      expect(d.sex).toBe('F');
      expect(d.age).toBeGreaterThanOrEqual(65);
      expect(d.age).toBeLessThanOrEqual(75);
    }

    expect(() => pickDemographics('bad', 'p1', config, { ageMin: 95, ageMax: 100 })).toThrow(
      /無交集/,
    );
    expect(hasDemographicIntersection(config, { ageMin: 95, ageMax: 100 })).toBe(false);
    expect(fitsDemographicConstraint({ sex: 'M', age: 70 }, { sexConstraint: 'F' })).toBe(false);
    expect(
      fitsDemographicConstraint(
        { sex: 'F', age: 70 },
        { ageMin: 65, ageMax: 75, sexConstraint: 'F' },
      ),
    ).toBe(true);
  });

  it('配對病房病例模板時只派給符合病人，空交集／無匹配產出略過報告且不靜靜放寬', () => {
    const baseTemplate: CaseTemplateRow = {
      id: 't-base',
      fsmId: 'f1',
      bed: 1,
      demographics: { name: 'A', code: 'FULL' },
      presentingComplaint: '發燒',
      pastMedicalHistory: [],
      knownDiagnoses: [],
      wards: ['MED'],
      diagnosisIds: ['pneumonia'],
      diagnosisTerms: ['pneumonia'],
      symptomsByState: { INITIAL: [] },
      reversibleCauseIds: [],
      deathCause: 'arrest',
    };
    const femaleOnly: CaseTemplateRow = { ...baseTemplate, id: 't-female', sexConstraint: 'F' };
    const impossibleAge: CaseTemplateRow = {
      ...baseTemplate,
      id: 't-bad',
      ageMin: 95,
      ageMax: 100,
    };

    const report = filterWardTemplatesWithReport([femaleOnly, impossibleAge], config);
    expect(report.eligible.map((t) => t.id)).toEqual(['t-female']);
    expect(report.skipped).toHaveLength(1);
    expect(report.skipped[0]?.templateId).toBe('t-bad');
    expect(report.skipped[0]?.reason).toMatch(/交集/);

    const matchedForMale = matchTemplatesForPatient([femaleOnly], { sex: 'M', age: 40 });
    expect(matchedForMale).toEqual([]);
    const matchedForFemale = matchTemplatesForPatient([femaleOnly], { sex: 'F', age: 40 });
    expect(matchedForFemale.map((t) => t.id)).toEqual(['t-female']);
  });
});

describe('pickAllergies（過敏屬於病人，隨機抽）', () => {
  const withAllergy = (chance: number): typeof config => ({
    ...config,
    patient: {
      ...config.patient,
      allergy: {
        chance,
        classes: [
          { id: 'penicillin', weight: 3 },
          { id: 'nsaid', weight: 1 },
        ],
      },
    },
  });

  it('同 seed 同病人 id ＝ 必定相同', () => {
    const cfg = withAllergy(0.5);
    expect(pickAllergies('s1', 'p1', cfg)).toEqual(pickAllergies('s1', 'p1', cfg));
  });

  it('機率 0 ＝ 永遠冇過敏；機率 1 ＝ 永遠有一個過敏類別', () => {
    for (let i = 0; i < 100; i += 1) {
      expect(pickAllergies(`s${String(i)}`, 'p1', withAllergy(0))).toEqual([]);
      expect(pickAllergies(`s${String(i)}`, 'p1', withAllergy(1))).toHaveLength(1);
    }
  });

  it('類別按權重抽，只會抽到設定入面嘅類別', () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 2000; i += 1) {
      for (const id of pickAllergies(`s${String(i)}`, 'p1', withAllergy(1))) {
        counts[id] = (counts[id] ?? 0) + 1;
      }
    }
    expect(Object.keys(counts).sort()).toEqual(['nsaid', 'penicillin']);
    expect(counts.penicillin ?? 0).toBeGreaterThan((counts.nsaid ?? 0) * 2);
  });
});
