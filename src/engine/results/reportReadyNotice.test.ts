/** 護士「報告已出」只對有內容的報告；缺內容的報告改為非臨床的資料缺口提示。 */
import { describe, expect, it } from 'vitest';
import type { CaseResultRow, EngineTables } from '../case/tables';
import type { Effect } from '../core/events';
import type { GameState } from '../core/state';
import {
  advance,
  aiRequests,
  feed,
  intentEvent,
  params,
  realEngine,
  zeroNoiseTables,
} from '../test/realEngine';
import { REPORT_MISSING_TEXT } from './sample';

const base = zeroNoiseTables();
const empty = { drugFormularyId: null, dose: null, route: null };
const CASE = realEngine(base).init(params('rdy')).patients.p1?.hidden.caseTemplateId ?? '';
const DONE_SEC = 900 + 1800 + 60;

const reviewedCxr: CaseResultRow = {
  id: 'cr-cxr-ready',
  caseTemplateId: CASE,
  resultId: 'res.cxr',
  kind: 'TEXT',
  analyte: null,
  value: null,
  unit: null,
  text: 'REVIEWED-CXR-TEXT',
  abnormal: true,
  state: '*',
  activation: 'ACTIVE',
  reviewStatus: 'REVIEWED',
  note: '',
};

function runCxr(rows: readonly CaseResultRow[]) {
  const tables: EngineTables = { ...base, 'case-results': rows };
  const engine = realEngine(tables);
  const placed = feed(engine, engine.init(params('rdy')), [
    intentEvent({
      type: 'PLACE_CATALOG',
      patientId: 'p1',
      catalogId: 'img.cxr',
      text: 'img.cxr',
      params: empty,
    }),
  ]).state;
  return advance(engine, placed, DONE_SEC);
}

const announcesReady = (effects: readonly Effect[]) =>
  aiRequests(effects).some((r) => JSON.stringify(r.context).includes('REPORT_LAB_READY'));

const lastReport = (state: GameState) => state.patients.p1?.visible.reports.at(-1);

describe('報告已出通知', () => {
  it('缺少內容：護士不報「報告已出」，只發出資料缺口提示', () => {
    const run = runCxr([]);
    expect(lastReport(run.state)?.text).toBe(REPORT_MISSING_TEXT);
    expect(announcesReady(run.effects)).toBe(false);
    expect(run.effects).toContainEqual({
      type: 'NOTICE',
      kind: 'REPORT_CONTENT_MISSING',
      tone: 'warn',
    });
  });

  it('有已審核內容：護士照常通知，沒有資料缺口提示', () => {
    const run = runCxr([reviewedCxr]);
    expect(lastReport(run.state)?.text).toBe('REVIEWED-CXR-TEXT');
    expect(announcesReady(run.effects)).toBe(true);
    expect(
      run.effects.some((e) => e.type === 'NOTICE' && e.kind === 'REPORT_CONTENT_MISSING'),
    ).toBe(false);
  });
});
