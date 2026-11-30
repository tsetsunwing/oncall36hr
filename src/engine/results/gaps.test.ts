import { describe, expect, it } from 'vitest';
import type { CaseResultRow, EngineTables } from '../case/tables';
import { params, realEngine, realTables } from '../test/realEngine';
import { buildReportGapList, checkReportGapList, formatReportGapList } from './gaps';
import { captureSample, REPORT_MISSING_TEXT } from './sample';

const tables = realTables();
const CASE = tables['case-templates'][0]?.id ?? '';

const caseRow = (resultId: string, over: Partial<CaseResultRow> = {}): CaseResultRow => ({
  id: `cr-${resultId}`,
  caseTemplateId: CASE,
  resultId,
  kind: 'TEXT',
  analyte: null,
  value: null,
  unit: null,
  text: 'CASE TEXT',
  abnormal: true,
  state: '*',
  activation: 'ACTIVE',
  reviewStatus: 'REVIEWED',
  note: '',
  ...over,
});

const gapOf = (list: ReturnType<typeof buildReportGapList>, caseId: string, resultId: string) =>
  list.cases
    .find((c) => c.caseTemplateId === caseId)
    ?.reports.filter((r) => r.resultId === resultId) ?? [];

describe('資料缺口清單', () => {
  const list = buildReportGapList(tables);

  it('同一份內容必得同一份清單，與表內次序無關', () => {
    const shuffled: EngineTables = {
      ...tables,
      results: [...tables.results].reverse(),
      'order-catalog': [...tables['order-catalog']].reverse(),
      'case-templates': [...tables['case-templates']].reverse(),
    };
    expect(JSON.stringify(buildReportGapList(shuffled))).toBe(JSON.stringify(list));
    expect(JSON.stringify(buildReportGapList(tables))).toBe(JSON.stringify(list));
  });

  it('每個可訂購的結果與每個個案都列出，沒有被略過的項目', () => {
    expect(checkReportGapList(tables, list)).toEqual([]);
    expect(list.summary.reportResults).toBe(85);
    expect(list.results.filter((r) => r.kind === 'REPORT')).toHaveLength(85);
    expect(list.cases).toHaveLength(tables['case-templates'].length);
    expect(list.results.map((r) => r.resultId)).toEqual(
      [...list.results.map((r) => r.resultId)].sort(),
    );
    const total =
      list.summary.sharedReviewed +
      list.summary.sharedPrototypeByDiagnosis +
      list.summary.sharedMissing;
    expect(total).toBe(85);
  });

  it('檢查能發現被略過的結果或個案', () => {
    const missingResult = { ...list, results: list.results.slice(1) };
    expect(checkReportGapList(tables, missingResult).join('\n')).toContain(
      `${list.results[0]?.resultId ?? ''} 未列入缺口清單`,
    );
    const missingCase = { ...list, cases: list.cases.slice(1) };
    expect(checkReportGapList(tables, missingCase).join('\n')).toContain('未列入缺口清單');
  });

  it('缺少內容、只有綁定診斷的原型內容與已審核內容各自分類', () => {
    const cxr = list.results.find((r) => r.resultId === 'res.cxr');
    expect(cxr?.sharedStatus).toBe('MISSING');
    expect(cxr?.catalogIds).toContain('img.cxr');
    const axr = list.results.find((r) => r.resultId === 'res.axr');
    expect(axr?.sharedStatus).toBe('PROTOTYPE_BY_DIAGNOSIS');
    expect(axr?.prototypeDiagnoses).toEqual(['gi-bleed', 'uti']);
    const reviewed: EngineTables = {
      ...tables,
      results: tables.results.map((r) =>
        r.id === 'res.cxr' ? { ...r, reviewStatus: 'REVIEWED' as const } : r,
      ),
    };
    expect(
      buildReportGapList(reviewed).results.find((r) => r.resultId === 'res.cxr')?.sharedStatus,
    ).toBe('REVIEWED');
  });

  it('個案層：缺少與原型內容逐狀態列出；已審核個案報告補上缺口，未審核的不算', () => {
    const before = gapOf(list, CASE, 'res.cxr');
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((g) => g.outcome === 'MISSING')).toBe(true);

    const filled = buildReportGapList({ ...tables, 'case-results': [caseRow('res.cxr')] });
    expect(gapOf(filled, CASE, 'res.cxr')).toEqual([]);
    expect(filled.cases.find((c) => c.caseTemplateId === CASE)?.caseSpecificResults).toBe(1);

    const unreviewed = buildReportGapList({
      ...tables,
      'case-results': [caseRow('res.cxr', { reviewStatus: 'PENDING_CLINICAL_REVIEW' })],
    });
    expect(gapOf(unreviewed, CASE, 'res.cxr')).toEqual(before);

    const inactive = buildReportGapList({
      ...tables,
      'case-results': [caseRow('res.cxr', { activation: 'INACTIVE' })],
    });
    expect(gapOf(inactive, CASE, 'res.cxr')).toEqual(before);
  });

  it('清單與遊戲內實際顯示一致（逐個報告類結果、逐個狀態）', () => {
    const state = realEngine(tables).init(params('gap-consistency'));
    const patient = state.patients.p1;
    if (!patient) throw new Error('no patient');
    const caseId = patient.hidden.caseTemplateId;
    const fsmState = patient.hidden.fsm.state;
    for (const result of tables.results.filter((r) => r.kind === 'REPORT')) {
      const snapshot = captureSample(patient, result, fsmState, 0, 's', 'o', tables);
      const gaps = gapOf(list, caseId, result.id).filter((g) => g.state === fsmState);
      if (snapshot.text === null)
        expect(
          gaps.map((g) => g.outcome),
          result.id,
        ).toEqual(['MISSING']);
      else if (snapshot.text.source === 'SHARED_PROTOTYPE')
        expect(
          gaps.map((g) => g.outcome),
          result.id,
        ).toEqual(['PROTOTYPE']);
      else expect(gaps, result.id).toEqual([]);
    }
  });

  it('化驗項目沒有任何數值來源時列入缺口，不會默默顯示正常值', () => {
    const custom: EngineTables = {
      ...tables,
      results: [
        ...tables.results,
        {
          id: 'res.test.nodata',
          kind: 'PANEL',
          label: 'No data panel',
          reportDelaySec: 60,
          reviewStatus: 'PENDING_CLINICAL_REVIEW',
          items: [
            {
              id: 'zzz',
              label: 'ZZZ',
              unit: 'u',
              decimals: 1,
              ref: { low: 1, high: 2 },
              byState: {},
            },
          ],
          textByState: {},
        },
      ],
      'order-catalog': [
        ...tables['order-catalog'],
        {
          ...(tables['order-catalog'].find((r) => r.id === 'lab.rft') ??
            tables['order-catalog'][0]),
          id: 'lab.test.nodata',
          resultId: 'res.test.nodata',
        } as EngineTables['order-catalog'][number],
      ],
    };
    const gaps = buildReportGapList(custom);
    expect(gaps.results.find((r) => r.resultId === 'res.test.nodata')?.labItemsWithoutData).toEqual(
      ['zzz'],
    );
    expect(gaps.summary.panelsWithoutData).toBe(1);
    expect(gaps.cases[0]?.labs.some((l) => l.itemId === 'zzz')).toBe(true);
    expect(checkReportGapList(custom, gaps)).toEqual([]);
  });

  it('沒有醫囑指向的結果也會列出，不被略過', () => {
    const custom: EngineTables = {
      ...tables,
      'order-catalog': tables['order-catalog'].filter((r) => r.resultId !== 'res.mri'),
    };
    expect(buildReportGapList(custom).unorderableResults).toContain('res.mri');
  });

  it('文字摘要包含指定字句與各缺口項目', () => {
    const text = formatReportGapList(list);
    expect(text).toContain(REPORT_MISSING_TEXT);
    expect(text).toContain('res.cxr');
    expect(text).toContain('res.axr');
  });
});
