import { describe, expect, it } from 'vitest';
import { getContent, rawContent, validateContent } from '@/content';
import {
  CLINICAL_TABLES_WITHOUT_FIELD,
  clinicalPlaceholders,
} from '../../scripts/clinical-placeholders';

describe('臨床審核佔位（M9、T-K）', () => {
  it('所有已標 reviewStatus 嘅列仍然係 PENDING_CLINICAL_REVIEW，冇簽核', () => {
    const report = clinicalPlaceholders();
    expect(report.other).toEqual([]);
    expect(report.pending.length).toBeGreaterThan(0);
    expect(report.pending.every((row) => row.reviewStatus === 'PENDING_CLINICAL_REVIEW')).toBe(
      true,
    );
  });

  it('T1、T2、T3、T8 冇簽核欄，亦冇被標成已審', () => {
    const report = clinicalPlaceholders();
    for (const table of CLINICAL_TABLES_WITHOUT_FIELD) {
      expect(report.noField).toContain(table);
      const listed = report.clinicalWithoutField.find((item) => item.table === table);
      expect(listed?.ids.length).toBeGreaterThan(0);
    }
  });

  it('藥物典型劑量仍然係 null（唔臆測劑量）', () => {
    for (const row of getContent().tables.formulary) {
      expect(row.typicalDose, row.id).toBeNull();
      expect(row.reviewStatus, row.id).toBe('PENDING_CLINICAL_REVIEW');
    }
  });

  it('rounds-topics 若填 caseTemplateId 須存在於 case-templates，且不可掩蓋診斷級題目覆蓋', () => {
    const badTpl = structuredClone(rawContent);
    (badTpl.tables['rounds-topics'] as Record<string, unknown>[]).push({
      id: 'bad-tpl-topic',
      diagnosisId: 'pneumonia',
      caseTemplateId: 'no-such-case-template',
      category: 'HISTORY',
      focus: '測試無效病例',
      keyFacts: [
        { id: 'f1', text: 'a' },
        { id: 'f2', text: 'b' },
      ],
      reviewStatus: 'PENDING_CLINICAL_REVIEW',
      note: '',
    });
    const badRes = validateContent(badTpl);
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.issues.some((i) => i.message.includes('no-such-case-template'))).toBe(true);
    }

    const maskCheck = structuredClone(rawContent);
    const topics = maskCheck.tables['rounds-topics'] as Record<string, unknown>[];
    maskCheck.tables['rounds-topics'] = topics.map((t) =>
      t.diagnosisId === 'pneumonia' ? { ...t, caseTemplateId: 'pna-ward-01' } : t,
    );
    const maskRes = validateContent(maskCheck);
    expect(maskRes.ok).toBe(false);
    if (!maskRes.ok) {
      expect(maskRes.issues.some((i) => i.message.includes('pneumonia'))).toBe(true);
    }
  });
});
