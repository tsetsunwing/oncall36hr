import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA } from '../core/state';
import { params, realEngine } from '../test/realEngine';
import {
  canonicalStringify,
  deserializeSnapshot,
  SAVE_FORMAT,
  serializeSnapshot,
} from './snapshot';

describe('save migration v17 → v18', () => {
  const engine = realEngine();

  it('舊 v17 存檔無結構化氧氣欄位時保持相容，唔會把實測 SpO2 當成設定目標', () => {
    const state = engine.init({ ...params('m18-legacy-o2'), ward: true });
    const raw = JSON.parse(serializeSnapshot(state, 'test')) as {
      state: {
        schema: number;
        orders: Record<string, Record<string, unknown>>;
      };
    };
    raw.state.schema = 17;
    raw.state.orders['o-legacy'] = {
      id: 'o-legacy',
      patientId: Object.keys(state.patients)[0] ?? 'p1',
      catalogId: 'oxygen.nasal',
      createdAt: 0,
      startsAt: 0,
      completesAt: 60,
      status: 'RUNNING',
      source: 'QUICKWORD',
      params: {
        drugFormularyId: null,
        dose: { value: 4, unit: 'L/min' },
        route: null,
        summary: 'Oxygen therapy Nasal cannula 4 L/min',
      },
      executor: null,
      executorKind: null,
      cancelledAt: null,
      resultStatus: null,
      sampledState: null,
      gate: null,
    };

    const loaded = deserializeSnapshot(
      canonicalStringify({ format: SAVE_FORMAT, appVersion: '0.17.0', state: raw.state }),
    );
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.migratedFrom).toBe(17);
    expect(loaded.state.schema).toBe(CURRENT_SCHEMA);
    expect(loaded.state.orders['o-legacy']?.params.oxygen).toBeUndefined();
  });

  it('v17 存檔若有舊版 oxygen target / humidification 字串會正規化至標準 ID', () => {
    const state = engine.init({ ...params('m18-norm-o2'), ward: true });
    const raw = JSON.parse(serializeSnapshot(state, 'test')) as {
      state: {
        schema: number;
        orders: Record<string, Record<string, unknown>>;
      };
    };
    raw.state.schema = 17;
    raw.state.orders['o-norm'] = {
      id: 'o-norm',
      patientId: Object.keys(state.patients)[0] ?? 'p1',
      catalogId: 'oxygen.venturi',
      createdAt: 0,
      startsAt: 0,
      completesAt: 60,
      status: 'RUNNING',
      source: 'QUICKWORD',
      params: {
        drugFormularyId: null,
        dose: { value: 31, unit: '%' },
        route: null,
        oxygen: {
          deviceId: 'venturi',
          spo2TargetId: 'copd',
          spo2TargetRange: { low: 88, high: 92 },
          humidificationId: 'cold',
          venturiFio2Pct: 31,
        },
      },
      executor: null,
      executorKind: null,
      cancelledAt: null,
      resultStatus: null,
      sampledState: null,
      gate: null,
    };

    const loaded = deserializeSnapshot(
      canonicalStringify({ format: SAVE_FORMAT, appVersion: '0.17.0', state: raw.state }),
    );
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.state.orders['o-norm']?.params.oxygen).toEqual({
      deviceId: 'venturi',
      spo2TargetId: 'copd_88_92',
      spo2TargetRange: { low: 88, high: 92 },
      humidificationId: 'bubble',
      venturiFio2Pct: 31,
    });
  });
});
