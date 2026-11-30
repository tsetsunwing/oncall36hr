/** 電腦掃描：部位、無對比劑、離開病房、取消、重複與停頓。 */
import { describe, expect, it } from 'vitest';
import { getConfig } from '@/content';
import { beginArrest } from '../acls/arrest';
import { awayOf } from '../case/away';
import type { CaseResultRow, EngineTables } from '../case/tables';
import type { EngineContext } from '../core/module';
import type { GameState } from '../core/state';
import { INSUFFICIENT_DATA_TEXT, REPORT_MISSING_TEXT } from '../results/sample';
import {
  advance,
  feed,
  intentEvent,
  params,
  realEngine,
  zeroNoiseTables,
} from '../test/realEngine';
import { listCtProtocols, resolveCtOrder, supportedCtProtocols } from './ctProtocol';

const base = zeroNoiseTables();
const empty = { drugFormularyId: null, dose: null, route: null };

const noDiagnosisRules = base.results.map((r) => ({ ...r, textByDiagnosis: undefined }));
const CASE = realEngine(base).init(params('ct')).patients.p1?.hidden.caseTemplateId ?? '';

const textRow = (resultId: string, text: string): CaseResultRow => ({
  id: `cr-${resultId}`,
  caseTemplateId: CASE,
  resultId,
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
});

function setup(rows: readonly CaseResultRow[] = []) {
  const tables: EngineTables = { ...base, results: noDiagnosisRules, 'case-results': rows };
  const engine = realEngine(tables);
  const ctx: EngineContext = { config: getConfig(), tables };
  return { engine, ctx, state: engine.init(params('ct')), tables };
}

const place = (catalogId: string) =>
  intentEvent({
    type: 'PLACE_CATALOG',
    patientId: 'p1',
    catalogId,
    text: catalogId,
    params: empty,
  });

const reportOf = (state: GameState) => state.patients.p1?.visible.reports.at(-1);
const SCAN_AND_REPORT = 1805 + 3700;

describe('CT 協定對照', () => {
  const { tables } = setup();

  it('列出目錄內所有部位；不用對比劑的每個部位各有一項', () => {
    const none = supportedCtProtocols(tables, 'NONE');
    expect(none.map((p) => p.bodyPart).sort()).toEqual(
      [...new Set(listCtProtocols(tables).map((p) => p.bodyPart))].sort(),
    );
    expect(none.length).toBe(4);
  });

  it('不支援的組合給出明確訊息，不借用其他部位或對比劑項目', () => {
    const result = resolveCtOrder(tables, 'HEAD', 'CONTRAST');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('CT_PROTOCOL_UNSUPPORTED');
      expect(result.message).toContain('腦部');
    }
    const ok = resolveCtOrder(tables, 'ABDOMEN_PELVIS', 'NONE');
    expect(ok).toEqual({ ok: true, catalogId: 'img.ct.abdomen.noncontrast' });
    const contrast = resolveCtOrder(tables, 'ABDOMEN_PELVIS', 'CONTRAST');
    expect(contrast).toEqual({ ok: true, catalogId: 'img.ct.abdomen' });
  });
});

describe('不同部位各自出報告', () => {
  it('每個部位只顯示自己的個案報告，未有報告的部位顯示未有可用報告', () => {
    const rows = [
      textRow('res.ct.brain', 'HEAD-TEXT'),
      textRow('res.ct.thorax', 'CHEST-TEXT'),
      textRow('res.ctpa', 'CTPA-CONTRAST-TEXT'),
    ];
    const { engine, state, tables } = setup(rows);
    const expected: Record<string, string> = {
      'img.ct.brain': 'HEAD-TEXT',
      'img.ct.thorax': 'CHEST-TEXT',
      'img.ct.abdomen.noncontrast': REPORT_MISSING_TEXT,
      'img.ct.kub': REPORT_MISSING_TEXT,
    };
    for (const p of supportedCtProtocols(tables, 'NONE')) {
      const placed = feed(engine, state, [place(p.catalogId)]).state;
      const done = advance(engine, placed, SCAN_AND_REPORT).state;
      expect(reportOf(done)?.text, p.catalogId).toBe(expected[p.catalogId]);
      expect(reportOf(done)?.text, p.catalogId).not.toContain('CONTRAST');
    }
  });

  it('掃描完成但報告未到：不顯示報告', () => {
    const { engine, state } = setup([textRow('res.ct.brain', 'HEAD-TEXT')]);
    const placed = feed(engine, state, [place('img.ct.brain')]).state;
    expect(reportOf(advance(engine, placed, 1805).state)).toBeUndefined();
  });

  it('資料不足一詞與未有可用報告各有用途，不互相混用', () => {
    expect(INSUFFICIENT_DATA_TEXT).not.toBe(REPORT_MISSING_TEXT);
  });
});

describe('離開病房、取消、重複與停頓', () => {
  it('掃描期間病人離開病房；取消後即時返回，亦不會出報告', () => {
    const { engine, ctx, state } = setup([textRow('res.ct.brain', 'HEAD-TEXT')]);
    const placed = feed(engine, state, [place('img.ct.brain')]).state;
    const running = advance(engine, placed, 60).state;
    expect(awayOf(running, 'p1', ctx)).not.toBeNull();
    const orderId = Object.values(running.orders).find((o) => o.catalogId === 'img.ct.brain')?.id;
    expect(orderId).toBeDefined();
    const cancelled = feed(engine, running, [
      intentEvent({ type: 'CANCEL_ORDER', orderId: orderId ?? '' }),
    ]).state;
    expect(awayOf(cancelled, 'p1', ctx)).toBeNull();
    expect(reportOf(advance(engine, cancelled, SCAN_AND_REPORT).state)).toBeUndefined();
  });

  it('同一項掃描未完成時再下單：拒絕並提示', () => {
    const { engine, state } = setup();
    const first = feed(engine, state, [place('img.ct.brain')]).state;
    const second = feed(engine, first, [place('img.ct.brain')]);
    expect(second.effects).toContainEqual({
      type: 'NOTICE',
      kind: 'ORDER_DUPLICATE',
      tone: 'warn',
    });
    expect(
      Object.values(second.state.orders).filter((o) => o.catalogId === 'img.ct.brain'),
    ).toHaveLength(1);
  });

  it('心臟停頓中不能送去掃描；停頓會召回正在掃描的病人', () => {
    const { engine, ctx, state } = setup();
    const arrest = beginArrest(state, 'p1', 'VENTRICULAR_FIBRILLATION', ctx, { rearrest: false });
    const rejected = feed(engine, arrest.state, [place('img.ct.brain')]);
    expect(rejected.effects).toContainEqual({
      type: 'NOTICE',
      kind: 'PATIENT_NOT_TRANSPORTABLE',
      tone: 'warn',
    });
    expect(Object.values(rejected.state.orders).some((o) => o.catalogId === 'img.ct.brain')).toBe(
      false,
    );

    const scanning = advance(engine, feed(engine, state, [place('img.ct.brain')]).state, 60).state;
    expect(awayOf(scanning, 'p1', ctx)).not.toBeNull();
    const recalled = beginArrest(scanning, 'p1', 'VENTRICULAR_FIBRILLATION', ctx, {
      rearrest: false,
    });
    expect(awayOf(recalled.state, 'p1', ctx)).toBeNull();
  });
});
