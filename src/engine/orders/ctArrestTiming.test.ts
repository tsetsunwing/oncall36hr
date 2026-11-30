/** 心臟停頓與電腦掃描的時間線：掃描中途停頓要中止，影像已完成後停頓則不影響報告。 */
import { describe, expect, it } from 'vitest';
import { getConfig } from '@/content';
import { beginArrest } from '../acls/arrest';
import { awayOf } from '../case/away';
import type { CaseResultRow, EngineTables } from '../case/tables';
import type { EngineContext } from '../core/module';
import type { GameState } from '../core/state';
import {
  advance,
  feed,
  intentEvent,
  params,
  realEngine,
  zeroNoiseTables,
} from '../test/realEngine';
import { SCAN_ABORTED_ARREST_REASON } from './scanAbort';

const base = zeroNoiseTables();
const empty = { drugFormularyId: null, dose: null, route: null };
const CASE = realEngine(base).init(params('cta')).patients.p1?.hidden.caseTemplateId ?? '';
const SCAN_SEC = 1800;
const REPORT_DELAY_SEC = 3600;

const row: CaseResultRow = {
  id: 'cr-brain',
  caseTemplateId: CASE,
  resultId: 'res.ct.brain',
  kind: 'TEXT',
  analyte: null,
  value: null,
  unit: null,
  text: 'HEAD-TEXT',
  abnormal: true,
  state: '*',
  activation: 'ACTIVE',
  reviewStatus: 'REVIEWED',
  note: '',
};

function setup() {
  const tables: EngineTables = { ...base, 'case-results': [row] };
  const engine = realEngine(tables);
  const ctx: EngineContext = { config: getConfig(), tables };
  const placed = feed(engine, engine.init(params('cta')), [
    intentEvent({
      type: 'PLACE_CATALOG',
      patientId: 'p1',
      catalogId: 'img.ct.brain',
      text: 'img.ct.brain',
      params: empty,
    }),
  ]).state;
  return { engine, ctx, placed };
}

const ctOrder = (state: GameState) =>
  Object.values(state.orders).find((o) => o.catalogId === 'img.ct.brain');
const reports = (state: GameState) => state.patients.p1?.visible.reports ?? [];
const arrest = (state: GameState, ctx: EngineContext) =>
  beginArrest(state, 'p1', 'VENTRICULAR_FIBRILLATION', ctx, { rearrest: false }).state;

describe('掃描未完成時停頓', () => {
  it('中止該掃描、召回病人，之後超過原定報告時間亦不會出報告', () => {
    const { engine, ctx, placed } = setup();
    const scanning = advance(engine, placed, 600).state;
    expect(ctOrder(scanning)?.status).toBe('RUNNING');
    expect(ctOrder(scanning)?.sampleSnapshot).toBeUndefined();
    expect(ctOrder(scanning)?.resultStatus).toBeNull();
    expect(awayOf(scanning, 'p1', ctx)).not.toBeNull();

    const arrested = arrest(scanning, ctx);
    const order = ctOrder(arrested);
    expect(order?.status).toBe('CANCELLED');
    expect(order?.cancelledAt).toBe(scanning.clock.t);
    expect(awayOf(arrested, 'p1', ctx)).toBeNull();
    expect(
      arrested.actionLog.find((e) => e.kind === 'ORDER' && e.orderId === order?.id)?.reasonCode,
    ).toBe(SCAN_ABORTED_ARREST_REASON);

    const later = advance(engine, arrested, SCAN_SEC + REPORT_DELAY_SEC + 600).state;
    expect(ctOrder(later)?.status).toBe('CANCELLED');
    expect(ctOrder(later)?.resultStatus).not.toBe('REPORTED');
    expect(ctOrder(later)?.sampledState).toBeNull();
    expect(reports(later)).toHaveLength(0);
  });

  it('MEWS 極高的病人下掃描單時不會被分數自動禁止', () => {
    const { engine, placed: normal } = setup();
    const patient = normal.patients.p1;
    if (!patient) throw new Error('missing patient');
    const critical: GameState = {
      ...engine.init(params('cta')),
      patients: {
        p1: {
          ...patient,
          visible: {
            ...patient.visible,
            vitals: { ...patient.visible.vitals, sbp: 60, hr: 160, rr: 40, spo2: 70 },
          },
        },
      },
    };
    const placed = feed(engine, critical, [
      intentEvent({
        type: 'PLACE_CATALOG',
        patientId: 'p1',
        catalogId: 'img.ct.brain',
        text: 'img.ct.brain',
        params: empty,
      }),
    ]).state;
    expect(ctOrder(placed)?.status).toBe('RUNNING');
  });
});

describe('掃描已完成、等報告時停頓', () => {
  it('不取消已取得的影像，報告仍然按時出', () => {
    const { engine, ctx, placed } = setup();
    const scanned = advance(engine, placed, SCAN_SEC + 10).state;
    expect(ctOrder(scanned)?.status).toBe('DONE');
    expect(ctOrder(scanned)?.resultStatus).toBe('PENDING');
    expect(ctOrder(scanned)?.sampleSnapshot).toBeDefined();
    expect(reports(scanned)).toHaveLength(0);

    const arrested = arrest(scanned, ctx);
    expect(ctOrder(arrested)?.status).toBe('DONE');
    expect(ctOrder(arrested)?.resultStatus).toBe('PENDING');
    expect(ctOrder(arrested)?.sampleSnapshot).toEqual(ctOrder(scanned)?.sampleSnapshot);

    const stillWaiting = advance(engine, arrested, REPORT_DELAY_SEC - 600).state;
    expect(reports(stillWaiting)).toHaveLength(0);

    const due = advance(engine, stillWaiting, 900).state;
    expect(ctOrder(due)?.status).toBe('DONE');
    expect(ctOrder(due)?.resultStatus).toBe('REPORTED');
    expect(reports(due).at(-1)?.text).toBe('HEAD-TEXT');
  });
});
