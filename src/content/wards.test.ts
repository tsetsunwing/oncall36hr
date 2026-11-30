import { describe, expect, it } from 'vitest';
import consultDepartments from './data/consult-departments.json';
import {
  DEFAULT_WARD_CODE,
  OPEN_WARDS,
  WARD_CODES,
  WARD_LIST,
  WARD_TO_CONSULT_DEPT,
  consultDeptForWard,
  isWardCode,
  isWardOpen,
  wardLabel,
  wardsForConsultDept,
} from './wards';

describe('病房清單', () => {
  it('52 個病房代碼，冇重複', () => {
    expect(WARD_CODES).toHaveLength(52);
    expect(new Set(WARD_CODES).size).toBe(52);
  });

  it('第一階段只開內科同外科病房', () => {
    expect(OPEN_WARDS.map((w) => w.code)).toEqual(['MED', 'SRG']);
    expect(DEFAULT_WARD_CODE).toBe('MED');
  });

  /** 兩個例外沿用醫院慣用寫法：HDU 中文叫加護病房、LW 中文叫產房 */
  const EXCEPTIONS = ['HDU', 'LW'];

  it('Unit 類唔會加 Ward，中文用部／室', () => {
    for (const def of WARD_LIST.filter((w) => w.kind === 'UNIT' && !EXCEPTIONS.includes(w.code))) {
      expect(def.en.endsWith('Ward')).toBe(false);
      expect(def.zh.endsWith('病房')).toBe(false);
    }
  });

  it('Ward 類英文加 Ward、中文加病房', () => {
    for (const def of WARD_LIST.filter((w) => w.kind === 'WARD' && !EXCEPTIONS.includes(w.code))) {
      expect(def.en.endsWith('Ward')).toBe(true);
      expect(def.zh.endsWith('病房')).toBe(true);
    }
  });

  it('標籤係中英並列', () => {
    expect(wardLabel('MED')).toBe('內科病房 General Medicine Ward');
    expect(wardLabel('SRG')).toBe('外科病房 General Surgery Ward');
  });

  it('第二階段病房保留作未來擴展且清楚標示尚未開放', () => {
    expect(isWardCode('SRG')).toBe(true);
    expect(isWardCode('AED')).toBe(true);
    expect(isWardCode('SURG')).toBe(false);
    expect(isWardCode('AandE')).toBe(false);
    expect(isWardOpen('MED')).toBe(true);
    expect(isWardOpen('SRG')).toBe(true);
    expect(isWardOpen('AED')).toBe(false);
    expect(isWardOpen('CARD')).toBe(false);
    const phase2 = WARD_LIST.filter((w) => w.phase === 2);
    expect(phase2.length).toBe(50);
    expect(phase2.every((w) => !isWardOpen(w.code))).toBe(true);
  });

  it('每個病房皆有顯式會診部門對照且目標部門存在', () => {
    const deptIds = new Set((consultDepartments as { id: string }[]).map((d) => d.id));
    expect(Object.keys(WARD_TO_CONSULT_DEPT).sort()).toEqual([...WARD_CODES].sort());
    for (const [wardCode, deptId] of Object.entries(WARD_TO_CONSULT_DEPT)) {
      if (deptId !== null) {
        expect(deptIds.has(deptId), `${wardCode} -> ${deptId}`).toBe(true);
      }
    }
    expect(consultDeptForWard('SRG')).toBe('SURGERY');
    expect(consultDeptForWard('AED')).toBe('AED');
    expect(wardsForConsultDept('SURGERY')).toContain('SRG');
  });
});
