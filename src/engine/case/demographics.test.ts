import { describe, expect, it } from 'vitest';
import { testConfig } from '../test/helpers';
import { pickDemographics } from './demographics';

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
      patient: { demographics: { ...config.patient.demographics, femaleShare: 0 } },
    };
    const allFemale = {
      ...config,
      patient: { demographics: { ...config.patient.demographics, femaleShare: 1 } },
    };
    for (let i = 0; i < 50; i += 1) {
      expect(pickDemographics(`x${String(i)}`, 'p1', allMale).sex).toBe('M');
      expect(pickDemographics(`x${String(i)}`, 'p1', allFemale).sex).toBe('F');
    }
  });
});
