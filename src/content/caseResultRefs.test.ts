import { describe, expect, it } from 'vitest';
import { getContent } from '@/content';
import { validateCaseResults } from './caseResultRefs';
import type { Tables } from './schema/tables';

const real = getContent().tables;
const template = real['case-templates'][0];
if (!template) throw new Error('需要至少一個 case template');

type Row = Tables['case-results'][number];

const analyte = (over: Partial<Row> = {}): Row => ({
  id: 'cr-1',
  caseTemplateId: template.id,
  resultId: 'res.rft',
  kind: 'ANALYTE',
  analyte: 'k',
  value: 6.8,
  unit: 'mmol/L',
  text: null,
  abnormal: null,
  state: '*',
  activation: 'INACTIVE',
  reviewStatus: 'PENDING_CLINICAL_REVIEW',
  note: '',
  ...over,
});

function check(rows: Row[]): string[] {
  const issues: string[] = [];
  validateCaseResults({ ...real, 'case-results': rows }, (_table, path, message) => {
    issues.push(`${path}: ${message}`);
  });
  return issues;
}

describe('case-results 交叉檢查', () => {
  it('內容庫本身沒有問題', () => {
    expect(check([])).toEqual([]);
  });

  it('合法的待審核列通過', () => {
    expect(check([analyte()])).toEqual([]);
  });

  it('未知個案、未知報告、未知項目、單位不符各自報錯', () => {
    expect(check([analyte({ caseTemplateId: 'nope' })]).join('\n')).toContain(
      '未知 case-templates',
    );
    expect(check([analyte({ resultId: 'res.nope' })]).join('\n')).toContain('未知 results');
    expect(check([analyte({ analyte: 'zzz' })]).length).toBeGreaterThan(0);
    expect(check([analyte({ unit: 'mg/L' })]).length).toBeGreaterThan(0);
  });

  it('不存在的狀態報錯，* 則可接受', () => {
    expect(check([analyte({ state: 'NO_SUCH_STATE' })]).join('\n')).toContain('沒有狀態');
    expect(check([analyte({ state: '*' })])).toEqual([]);
  });

  it('同一個案、報告、項目、狀態重複報錯', () => {
    expect(check([analyte(), analyte({ id: 'cr-2' })]).length).toBeGreaterThan(0);
  });

  it('未經審核的列不能啟用', () => {
    expect(check([analyte({ activation: 'ACTIVE' })]).length).toBeGreaterThan(0);
  });
});
