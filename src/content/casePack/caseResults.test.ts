import { describe, expect, it } from 'vitest';
import { getContent } from '@/content';
import { caseResultSchema } from '../schema/caseResultTables';
import { compileCasePackResults } from './caseResults';
import { createBlankCasePack } from './blankPack';
import type { CasePack } from './types';

const tables = getContent().tables;
const blank = createBlankCasePack();
const pack = (over: Partial<CasePack>): CasePack => ({ ...blank, caseId: 'case-x', ...over });

describe('個案包轉個案專屬結果', () => {
  it('輸出待審核、未啟用的列，並通過 schema', () => {
    const { rows, issues } = compileCasePackResults(
      pack({
        labs: [
          {
            testRef: 'lab.rft',
            required: true,
            stateKey: '',
            analyte: 'k',
            value: 6.8,
            unit: 'mmol/L',
          },
        ],
        radiology: [
          { studyRef: 'img.ct.brain', required: true, stateKey: 'INITIAL', textReport: ' 報告 ' },
        ],
      }),
      tables,
    );
    expect(issues).toEqual([]);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.activation).toBe('INACTIVE');
      expect(row.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');
      expect(caseResultSchema.safeParse(row).success).toBe(true);
    }
    expect(rows[0]?.state).toBe('*');
    expect(rows[1]?.text).toBe('報告');
  });

  it('缺數值、單位不符、未知項目、空白報告不輸出並列出原因', () => {
    const { rows, issues } = compileCasePackResults(
      pack({
        labs: [
          { testRef: 'lab.rft', required: true, stateKey: '', analyte: 'k', value: null },
          {
            testRef: 'lab.rft',
            required: true,
            stateKey: '',
            analyte: 'k',
            value: 5,
            unit: 'mg/L',
          },
          { testRef: 'lab.rft', required: true, stateKey: '', analyte: 'nope', value: 5 },
        ],
        radiology: [{ studyRef: 'img.ct.brain', required: true, stateKey: '', textReport: '  ' }],
      }),
      tables,
    );
    expect(rows).toEqual([]);
    expect(issues).toHaveLength(4);
  });
});
