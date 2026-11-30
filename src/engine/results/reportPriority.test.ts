/** 報告內容次序：個案已審核 → 共用已審核 → 綁定診斷的原型內容（附警告）→ 內容尚未設定。 */
import { describe, expect, it } from 'vitest';
import type { CaseResultRow, EngineTables, ResultRow } from '../case/tables';
import type { GameState } from '../core/state';
import {
  advance,
  feed,
  intentEvent,
  params,
  realEngine,
  zeroNoiseTables,
} from '../test/realEngine';
import { buildReport, reportContentStatus } from './results';
import { captureSample, REPORT_MISSING_TEXT } from './sample';

const base = zeroNoiseTables();
const empty = { drugFormularyId: null, dose: null, route: null };
const CASE = realEngine(base).init(params('prio')).patients.p1?.hidden.caseTemplateId ?? '';
const DONE_SEC = 900 + 1800 + 60;

const place = (catalogId: string) =>
  intentEvent({
    type: 'PLACE_CATALOG',
    patientId: 'p1',
    catalogId,
    text: catalogId,
    params: empty,
  });

const caseText = (text: string, over: Partial<CaseResultRow> = {}): CaseResultRow => ({
  id: `cr-${text}`,
  caseTemplateId: CASE,
  resultId: 'res.cxr',
  kind: 'TEXT',
  analyte: null,
  value: null,
  unit: null,
  text,
  abnormal: true,
  state: '*',
  activation: 'ACTIVE',
  reviewStatus: 'REVIEWED',
  note: '',
  ...over,
});

function withCxr(change: (row: ResultRow) => ResultRow, rows: CaseResultRow[] = []): EngineTables {
  return {
    ...base,
    results: base.results.map((r) => (r.id === 'res.cxr' ? change(r) : r)),
    'case-results': rows,
  };
}

function setDiagnoses(state: GameState, diagnosisIds: string[]): GameState {
  const patient = state.patients.p1;
  if (!patient) throw new Error('no patient');
  return {
    ...state,
    patients: {
      ...state.patients,
      p1: { ...patient, hidden: { ...patient.hidden, diagnosisIds } },
    },
  };
}

function runCxr(tables: EngineTables, diagnosisIds?: string[]) {
  const engine = realEngine(tables);
  let state = engine.init(params('prio'));
  if (diagnosisIds) state = setDiagnoses(state, diagnosisIds);
  state = feed(engine, state, [place('img.cxr')]).state;
  state = advance(engine, state, DONE_SEC).state;
  const report = state.patients.p1?.visible.reports.at(-1);
  if (!report) throw new Error('報告未出');
  return { report, state, engine };
}

const prototypeDiagnosis = (row: ResultRow): ResultRow => ({
  ...row,
  textByDiagnosis: {
    pneumonia: { '*': { text: 'PNEUMONIA-PROTOTYPE', abnormal: true } },
    pe: { '*': { text: 'PE-ABNORMAL-OTHER-DIAGNOSIS', abnormal: true } },
  },
});

describe('報告內容次序', () => {
  it('文字常量與指定字句完全一致', () => {
    expect(REPORT_MISSING_TEXT).toBe('報告內容尚未設定（遊戲資料待補充）');
  });

  it('1. 已審核的個案專屬報告優先於共用報告', () => {
    const tables = withCxr(
      (r) => ({ ...prototypeDiagnosis(r), reviewStatus: 'REVIEWED' }),
      [caseText('CASE-REVIEWED')],
    );
    const { report } = runCxr(tables);
    expect(report.text).toBe('CASE-REVIEWED');
    expect(report.source).toBe('CASE_GENERAL');
    expect(reportContentStatus(report)).toBe('REVIEWED');
  });

  it('個案列未審核或未啟用時視同不存在', () => {
    const tables = withCxr(
      (r) => r,
      [
        caseText('PENDING-ROW', { reviewStatus: 'PENDING_CLINICAL_REVIEW' }),
        caseText('INACTIVE-ROW', { activation: 'INACTIVE', id: 'cr-2' }),
      ],
    );
    const { report } = runCxr(tables);
    expect(report.text).toBe(REPORT_MISSING_TEXT);
  });

  it('2. 沒有個案報告時使用已審核的共用報告（先診斷、後預設），不帶原型警告', () => {
    const byDiagnosis = withCxr((r) => ({ ...prototypeDiagnosis(r), reviewStatus: 'REVIEWED' }));
    const a = runCxr(byDiagnosis);
    expect(a.report.text).toBe('PNEUMONIA-PROTOTYPE');
    expect(a.report.source).toBe('SHARED_REVIEWED');
    expect(reportContentStatus(a.report)).toBe('REVIEWED');

    const general = withCxr((r) => ({
      ...r,
      reviewStatus: 'REVIEWED',
      textByState: { '*': { text: 'SHARED-REVIEWED-GENERAL', abnormal: false } },
    }));
    const b = runCxr(general, ['aki']);
    expect(b.report.text).toBe('SHARED-REVIEWED-GENERAL');
    expect(b.report.source).toBe('SHARED_REVIEWED');
  });

  it('3. 原型內容只在綁定病人診斷時顯示，並標示為原型', () => {
    const tables = withCxr(prototypeDiagnosis);
    const { report } = runCxr(tables);
    expect(report.text).toBe('PNEUMONIA-PROTOTYPE');
    expect(report.source).toBe('SHARED_PROTOTYPE');
    expect(report.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');
    expect(reportContentStatus(report)).toBe('PROTOTYPE');
  });

  it('診斷不符：顯示內容尚未設定，不借用其他診斷的異常文字', () => {
    const { report } = runCxr(withCxr(prototypeDiagnosis), ['aki']);
    expect(report.text).toBe(REPORT_MISSING_TEXT);
    expect(report.text).not.toContain('PE-ABNORMAL');
    expect(report.text).not.toContain('PNEUMONIA');
    expect(report.source).toBe('MISSING');
    expect(report.abnormal).toBe(false);
    expect(reportContentStatus(report)).toBe('MISSING');
  });

  it('原型報告的預設文字（textByState）不會自動套用成報告', () => {
    const real = runCxr(base);
    expect(real.report.text).toBe(REPORT_MISSING_TEXT);
    const cxr = base.results.find((r) => r.id === 'res.cxr');
    expect(cxr?.textByState['*']?.text).toBeTruthy();
    expect(real.report.text).not.toBe(cxr?.textByState['*']?.text);
  });

  it('4. 報告時間未到不顯示內容；時間到了才顯示缺少內容', () => {
    const engine = realEngine(base);
    let state = engine.init(params('prio'));
    state = feed(engine, state, [place('img.cxr')]).state;
    state = advance(engine, state, 901 + 300).state;
    const order = Object.values(state.orders).find((o) => o.catalogId === 'img.cxr');
    expect(order?.resultStatus).toBe('PENDING');
    expect(state.patients.p1?.visible.reports).toHaveLength(0);
    state = advance(engine, state, 1800).state;
    const after = Object.values(state.orders).find((o) => o.catalogId === 'img.cxr');
    expect(after?.resultStatus).toBe('REPORTED');
    expect(state.patients.p1?.visible.reports.at(-1)?.text).toBe(REPORT_MISSING_TEXT);
  });
});

describe('全部報告類檢查', () => {
  it('每一項報告類結果：只會是個案／共用內容、綁定診斷的原型內容，或內容尚未設定', () => {
    const engine = realEngine(base);
    const state = engine.init(params('prio-all'));
    const patient = state.patients.p1;
    if (!patient) throw new Error('no patient');
    const reports = base.results.filter((r) => r.kind === 'REPORT');
    expect(reports.length).toBe(85);
    let missing = 0;
    let prototype = 0;
    for (const result of reports) {
      const order = {
        id: 'o-x',
        patientId: 'p1',
        catalogId: result.id,
        sampleSnapshot: captureSample(
          patient,
          result,
          patient.hidden.fsm.state,
          0,
          'seed',
          'o-x',
          base,
        ),
      };
      const report = buildReport(order as never, result, result.label, 10);
      if (report.source === 'MISSING') {
        missing += 1;
        expect(report.text, result.id).toBe(REPORT_MISSING_TEXT);
        expect(report.abnormal, result.id).toBe(false);
      } else {
        prototype += 1;
        expect(report.source, result.id).toBe('SHARED_PROTOTYPE');
        expect(
          patient.hidden.diagnosisIds.some((id) => result.textByDiagnosis?.[id] !== undefined),
          result.id,
        ).toBe(true);
      }
    }
    expect(missing + prototype).toBe(85);
    expect(missing).toBeGreaterThan(0);
  });
});
