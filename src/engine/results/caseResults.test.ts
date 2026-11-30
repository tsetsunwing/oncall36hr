/** 個案專屬結果：只影響該個案、採樣當刻凍結、缺資料明確顯示。 */
import { describe, expect, it } from 'vitest';
import { resultItemIndex, seedLabs } from '../case/labs';
import type { CaseResultRow, EngineTables } from '../case/tables';
import type { GameState } from '../core/state';
import {
  advance,
  feed,
  intentEvent,
  params,
  realEngine,
  zeroNoiseTables,
} from '../test/realEngine';
import { INSUFFICIENT_DATA_TEXT, REPORT_MISSING_TEXT } from './sample';

const base = zeroNoiseTables();
const empty = { drugFormularyId: null, dose: null, route: null };
let counter = 0;

function analyteRow(caseTemplateId: string, over: Partial<CaseResultRow> = {}): CaseResultRow {
  counter += 1;
  return {
    id: `cr-${String(counter)}`,
    caseTemplateId,
    resultId: 'res.rft',
    kind: 'ANALYTE',
    analyte: 'k',
    value: 6.8,
    unit: 'mmol/L',
    text: null,
    abnormal: null,
    state: '*',
    activation: 'ACTIVE',
    reviewStatus: 'REVIEWED',
    note: '',
    ...over,
  };
}

function textRow(caseTemplateId: string, resultId: string, over: Partial<CaseResultRow> = {}) {
  return analyteRow(caseTemplateId, {
    resultId,
    kind: 'TEXT',
    analyte: null,
    value: null,
    unit: null,
    text: 'CASE-TEXT',
    abnormal: true,
    ...over,
  });
}

function setup(rows: readonly CaseResultRow[], extra: Partial<EngineTables> = {}) {
  const tables: EngineTables = { ...base, 'energy-config': [], ...extra, 'case-results': rows };
  const engine = realEngine(tables);
  const state = engine.init(params('case-results'));
  const caseId = state.patients.p1?.hidden.caseTemplateId ?? '';
  return { engine, state, caseId, tables };
}

const place = (catalogId: string) =>
  intentEvent({
    type: 'PLACE_CATALOG',
    patientId: 'p1',
    catalogId,
    text: catalogId,
    params: empty,
  });

function withPatient(
  state: GameState,
  change: (p: NonNullable<GameState['patients']['p1']>) => void,
) {
  const patient = state.patients.p1;
  if (!patient) throw new Error('no patient');
  const copy = structuredClone(patient);
  change(copy);
  return { ...state, patients: { ...state.patients, p1: copy } };
}

function valueOf(state: GameState, label: string, nth = -1): string | undefined {
  const reports = state.patients.p1?.visible.reports ?? [];
  const report = reports.at(nth);
  return report?.items.find((item) => item.label === label)?.valueText;
}

const CASE = setup([]).caseId;
const RFT_DONE = 300 + 1500 + 10;

describe('個案專屬化驗數值', () => {
  it('同一診斷、不同個案：只有指定個案顯示個案數值，未指定項目照共用規則', () => {
    const a = setup([analyteRow(CASE)]);
    const stateB = withPatient(a.state, (p) => {
      p.hidden.caseTemplateId = 'another-case';
    });
    const runA = advance(
      a.engine,
      feed(a.engine, a.state, [place('lab.rft')]).state,
      RFT_DONE,
    ).state;
    const runB = advance(
      a.engine,
      feed(a.engine, stateB, [place('lab.rft')]).state,
      RFT_DONE,
    ).state;
    expect(valueOf(runA, 'K')).toBe('6.8 mmol/L');
    expect(valueOf(runB, 'K')).not.toBe('6.8 mmol/L');
    expect(valueOf(runA, 'Na')).toBe(valueOf(runB, 'Na'));
    expect(a.state.patients.p1?.hidden.diagnosisIds).toEqual(
      stateB.patients.p1.hidden.diagnosisIds,
    );
    const k = runA.patients.p1?.visible.reports[0]?.items.find((i) => i.label === 'K');
    expect(k?.basis).toBe('CASE');
    expect(runA.patients.p1?.visible.reports[0]?.items.find((i) => i.label === 'Na')?.basis).toBe(
      'SHARED',
    );
  });

  it('INACTIVE 的列等同不存在', () => {
    const { engine, state } = setup([analyteRow(CASE, { activation: 'INACTIVE' })]);
    const done = advance(engine, feed(engine, state, [place('lab.rft')]).state, RFT_DONE).state;
    expect(valueOf(done, 'K')).not.toBe('6.8 mmol/L');
  });

  it('個案＋狀態優先於個案通用；轉換狀態改用另一列，治療修飾值保留', () => {
    const { engine, state } = setup([
      analyteRow(CASE, { value: 6.8, state: 'DETERIORATING' }),
      analyteRow(CASE, { value: 5.0, state: 'STABILISING' }),
      analyteRow(CASE, { value: 4.0, state: '*' }),
    ]);
    expect(state.patients.p1?.hidden.fsm.state).toBe('DETERIORATING');
    let s = advance(engine, feed(engine, state, [place('lab.rft')]).state, RFT_DONE).state;
    expect(valueOf(s, 'K')).toBe('6.8 mmol/L');

    s = withPatient(s, (p) => {
      p.hidden.labModifiers.push({
        analyte: 'k',
        delta: -2,
        appliedAt: s.clock.t,
        decayPerHour: 0,
        decayUnless: null,
        capLow: null,
        capHigh: null,
      });
      p.hidden.fsm.state = 'STABILISING';
    });
    s = advance(engine, feed(engine, s, [place('lab.rft')]).state, RFT_DONE).state;
    expect(valueOf(s, 'K')).toBe('3.0 mmol/L');

    s = withPatient(s, (p) => {
      p.hidden.fsm.state = 'SEPTIC_SHOCK';
    });
    s = advance(engine, feed(engine, s, [place('lab.rft')]).state, RFT_DONE).state;
    expect(valueOf(s, 'K')).toBe('2.0 mmol/L');
  });

  it('採樣後才做治療：報告仍是採樣當刻的值；之後重複採樣才反映治療', () => {
    const { engine, state } = setup([analyteRow(CASE)]);
    let s = feed(engine, state, [place('lab.rft')]).state;
    s = advance(engine, s, 301).state;
    const order = Object.values(s.orders).find((o) => o.catalogId === 'lab.rft');
    expect(order?.resultStatus).toBe('PENDING');
    expect(order?.sampleSnapshot?.labs.k?.value).toBe(6.8);

    s = withPatient(s, (p) => {
      p.hidden.labModifiers.push({
        analyte: 'k',
        delta: -2,
        appliedAt: s.clock.t,
        decayPerHour: 0,
        decayUnless: null,
        capLow: null,
        capHigh: null,
      });
    });
    s = advance(engine, s, 1600).state;
    expect(valueOf(s, 'K')).toBe('6.8 mmol/L');

    s = advance(engine, feed(engine, s, [place('lab.rft')]).state, RFT_DONE).state;
    expect(valueOf(s, 'K')).toBe('4.8 mmol/L');
    const again = advance(engine, feed(engine, s, [place('lab.rft')]).state, RFT_DONE).state;
    expect(valueOf(again, 'K')).toBe('4.8 mmol/L');
    expect(valueOf(again, 'K', 0)).toBe('6.8 mmol/L');
  });

  it('沒有任何可用數值：顯示資料不足，不顯示正常值', () => {
    const nodata = {
      id: 'res.test.nodata',
      kind: 'PANEL' as const,
      label: 'No data panel',
      reportDelaySec: 60,
      reviewStatus: 'PENDING_CLINICAL_REVIEW' as const,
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
    };
    const catalog = {
      ...(base['order-catalog'].find((r) => r.id === 'lab.rft') ?? base['order-catalog'][0]),
      id: 'lab.test.nodata',
      resultId: 'res.test.nodata',
      fixedDurationSec: 60,
    } as EngineTables['order-catalog'][number];
    const { engine, state } = setup([], {
      results: [...base.results, nodata],
      'order-catalog': [...base['order-catalog'], catalog],
    });
    const done = advance(engine, feed(engine, state, [place('lab.test.nodata')]).state, 130).state;
    const item = done.patients.p1?.visible.reports[0]?.items[0];
    expect(item?.valueText).toBe(INSUFFICIENT_DATA_TEXT);
    expect(item?.flag).toBeNull();
    expect(item?.basis).toBe('INSUFFICIENT');
  });
});

describe('個案專屬報告文字', () => {
  const noDiagnosisRules = (tables: EngineTables) =>
    tables.results.map((r) => ({ ...r, textByDiagnosis: undefined }));

  it('只在報告到時才顯示，只屬於指定個案與狀態，其他個案不會借用', () => {
    const caseId = CASE;
    const rows = [
      textRow(caseId, 'res.ct.thorax', { text: 'CASE-A-CT', state: 'DETERIORATING' }),
      textRow(caseId, 'res.ct.thorax', { text: 'WRONG-STATE', state: 'STABILISING' }),
      textRow(caseId, 'res.ctpa', { text: 'CONTRAST-ONLY' }),
    ];
    const a = setup(rows, { results: noDiagnosisRules(base) });
    const stateB = withPatient(a.state, (p) => {
      p.hidden.caseTemplateId = 'another-case';
    });
    const placedA = feed(a.engine, a.state, [place('img.ct.thorax')]).state;
    const placedB = feed(a.engine, stateB, [place('img.ct.thorax')]).state;
    const scanDone = advance(a.engine, placedA, 1805).state;
    expect(scanDone.patients.p1?.visible.reports).toHaveLength(0);

    const reportA = advance(a.engine, scanDone, 3700).state.patients.p1?.visible.reports[0];
    expect(reportA?.text).toBe('CASE-A-CT');
    expect(reportA?.source).toBe('CASE_STATE');

    const reportB = advance(a.engine, advance(a.engine, placedB, 1805).state, 3700).state.patients
      .p1?.visible.reports[0];
    expect(reportB?.text).toBe(REPORT_MISSING_TEXT);
    expect(reportB?.source).toBe('MISSING');
  });

  it('沒有個案文字也沒有適用規則：顯示未有可用報告，不借用其他檢查', () => {
    const { engine, state } = setup([], { results: noDiagnosisRules(base) });
    const done = advance(
      engine,
      advance(engine, feed(engine, state, [place('img.ct.abdomen.noncontrast')]).state, 1805).state,
      3700,
    ).state;
    expect(done.patients.p1?.visible.reports[0]?.text).toBe(REPORT_MISSING_TEXT);
  });

  it('個案通用文字（state 為 *）在沒有指定狀態列時使用', () => {
    const caseId = CASE;
    const { engine, state } = setup(
      [textRow(caseId, 'res.ct.brain', { text: 'GENERAL', state: '*' })],
      {
        results: noDiagnosisRules(base),
      },
    );
    const done = advance(
      engine,
      advance(engine, feed(engine, state, [place('img.ct.brain')]).state, 1805).state,
      3700,
    ).state;
    const report = done.patients.p1?.visible.reports[0];
    expect(report?.text).toBe('GENERAL');
    expect(report?.source).toBe('CASE_GENERAL');
  });
});

describe('共用項目定義不受 results 表次序影響', () => {
  it('乳酸同時出現在兩張報告：反轉表次序，起始值一樣', () => {
    const reversed: EngineTables = { ...base, results: [...base.results].reverse() };
    expect(resultItemIndex(reversed).get('lactate')).toEqual(resultItemIndex(base).get('lactate'));
    const input = {
      patientId: 'p1',
      seed: 's',
      sex: 'M' as const,
      age: 60,
      diagnosisIds: ['sepsis'],
      state: 'DETERIORATING',
      t: 0,
    };
    expect(seedLabs({ ...input, tables: reversed })).toEqual(seedLabs({ ...input, tables: base }));
  });
});
