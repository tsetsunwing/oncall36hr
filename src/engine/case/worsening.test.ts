import { describe, expect, it } from 'vitest';
import { onlyResus, start, wait } from '../acls/kit';
import { realEngine, realTables } from '../test/realEngine';
import type { EngineTables } from './tables';
import { driftLabValue, driftVitals, type WorseningDrift } from './worsening';

const MONITOR_SPO2 = {
  kind: 'VITAL',
  key: 'spo2',
  direction: 'BELOW',
  threshold: 60,
  unit: '%',
} as const;

function tablesWithWorsening(worseToArrestMin: number | undefined): EngineTables {
  const tables = realTables();
  return {
    ...tables,
    'case-fsm': tables['case-fsm'].map((fsm) =>
      fsm.id === 'cell-01'
        ? {
            ...fsm,
            states: {
              ...fsm.states,
              STABILISING: { ...fsm.states.STABILISING!, worsening: true },
              ARREST_VF: {
                trajectory: 'acls.pulseless',
                arrest: { rhythm: 'VENTRICULAR_FIBRILLATION' },
              },
            },
          }
        : fsm,
    ),
    'case-templates': tables['case-templates'].map((tpl) =>
      tpl.id === 'cell-01'
        ? {
            ...tpl,
            reversibleCauseIds: ['cause.hypoxia', 'cause.hyperkalaemia'],
            worseToArrestMin,
          }
        : tpl,
    ),
  };
}

describe('5H5T 惡化階段數值漂移', () => {
  it('每個可逆病因都有數值閾值監察（佔位數字，待臨床審核）', () => {
    const causes = realTables()['acls-transitions'].flatMap((r) => (r.kind === 'CAUSE' ? [r] : []));
    expect(causes.length).toBeGreaterThanOrEqual(10);
    expect(causes.filter((c) => c.group === 'H').length).toBeGreaterThanOrEqual(5);
    expect(causes.filter((c) => c.group === 'T').length).toBeGreaterThanOrEqual(5);
    for (const cause of causes) {
      expect(Number.isFinite(cause.monitor.threshold), cause.id).toBe(true);
      expect(cause.reviewStatus).toBe('PENDING_CLINICAL_REVIEW');
    }
  });

  it('生命徵象由當前值線性漂向閾值，伴隨 DBP 同步', () => {
    const drift: WorseningDrift = {
      progress: 0.5,
      monitors: [
        MONITOR_SPO2,
        {
          kind: 'VITAL',
          key: 'sbp',
          direction: 'BELOW',
          threshold: 50,
          unit: 'mmHg',
          companions: [{ key: 'dbp', threshold: 30 }],
        },
      ],
    };
    const out = driftVitals({ hr: 100, sbp: 110, dbp: 70, spo2: 90, rr: 20, temp: 37 }, drift);
    expect(out.spo2).toBe(75);
    expect(out.sbp).toBe(80);
    expect(out.dbp).toBe(50);
    expect(out.hr).toBe(100);
    const none = driftVitals(
      { hr: 100, sbp: 110, dbp: 70, spo2: 90, rr: 20, temp: 37 },
      { ...drift, progress: 0 },
    );
    expect(none.spo2).toBe(90);
  });

  it('已經越過閾值嘅數值唔會被拉返轉頭；化驗值按方向漂移', () => {
    const drift: WorseningDrift = {
      progress: 0.5,
      monitors: [
        MONITOR_SPO2,
        { kind: 'LAB', key: 'k', direction: 'ABOVE', threshold: 8, unit: 'mmol/L' },
      ],
    };
    expect(driftVitals({ hr: 1, sbp: 1, dbp: 1, spo2: 50, rr: 1, temp: 1 }, drift).spo2).toBe(50);
    expect(driftLabValue('k', 5, 1, drift)).toBe(6.5);
    expect(driftLabValue('na', 140, 0, drift)).toBe(140);
    expect(driftLabValue('k', 5, 1, null)).toBe(5);
  });

  it('惡化階段內 SpO2 逐步跌，到 worseToArrestMin 即心臟停頓', () => {
    const engine = realEngine(tablesWithWorsening(30));
    let session = start('worsening-1', 'cell-01', {}, engine);
    const spo2: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      session = wait(session, 300);
      spo2.push(session.state.patients.p1?.visible.vitals.spo2 ?? 0);
    }
    expect(onlyResus(session.state)).toBeUndefined();
    expect(spo2[4]!).toBeLessThan(spo2[0]!);
    expect(spo2[4]!).toBeLessThan(75);
    session = wait(session, 360);
    expect(onlyResus(session.state)?.status).toBe('ARREST');
  });

  it('冇設 worseToArrestMin 嘅病例唔會漂移或強制心停', () => {
    const engine = realEngine(tablesWithWorsening(undefined));
    let session = start('worsening-2', 'cell-01', {}, engine);
    session = wait(session, 3600);
    expect(onlyResus(session.state)).toBeUndefined();
    expect(session.state.patients.p1?.visible.vitals.spo2 ?? 0).toBeGreaterThan(80);
  });
});
