import { describe, expect, it } from 'vitest';
import type { DrugOverrideRow } from '@/content/drugEffects';
import type { GameState } from '../core/state';
import {
  advance,
  feed,
  intentEvent,
  params,
  realEngine,
  zeroNoiseTables,
} from '../test/realEngine';

const DRUG_ID = 'dobutamine--sympathomimetics--general-drugs';
const base = zeroNoiseTables();
const drugName = base['treatment-drugs'].find((row) => row.id === DRUG_ID)?.name ?? '';

function override(status: string, dose: { min: number; max: number }): DrugOverrideRow {
  return {
    id: `ovr.${status}`,
    drug: drugName,
    status,
    setsFlags: ['ppi.iv'],
    usualDoseMin: dose.min,
    usualDoseMax: dose.max,
    doseUnit: 'mg',
    ordinaryRoutes: ['IV'],
    deltaSbp: 0,
    deltaHr: 0,
    deltaRr: 0,
    deltaTempC: 0,
    note: 'test',
  };
}

function placeAndComplete(overrides: DrugOverrideRow[], doseValue: number) {
  const engine = realEngine({ ...base, 'drug-effect-overrides': overrides });
  const placed = feed(engine, engine.init(params('override-flags')), [
    intentEvent({
      type: 'PLACE_CATALOG',
      patientId: 'p1',
      catalogId: 'drug.unlisted',
      text: `${drugName} ${String(doseValue)} mg IV`,
      params: {
        drugFormularyId: null,
        dose: { value: doseValue, unit: 'mg' },
        route: 'IV',
        treatmentDrugId: DRUG_ID,
      },
    }),
  ]);
  return advance(engine, placed.state, 900).state;
}

function drugOrder(state: GameState) {
  const order = Object.values(state.orders).find((item) => item.catalogId === 'drug.unlisted');
  if (!order) throw new Error('沒有藥物醫囑');
  return order;
}

function flagsOf(state: GameState): readonly string[] {
  return state.patients.p1?.hidden.fsm.flags ?? [];
}

describe('ACTIVE 覆寫嘅 sets_flags 真正寫入狀態機', () => {
  it('ACTIVE 且劑量途徑合格：完成醫囑後病人帶有該旗標', () => {
    const state = placeAndComplete([override('ACTIVE', { min: 1, max: 10 })], 5);
    const order = drugOrder(state);
    expect(order.status).toBe('DONE');
    expect(order.effectFlags).toEqual(['ppi.iv']);
    expect(flagsOf(state)).toContain('ppi.iv');
  });

  it('EXAMPLE 覆寫唔生效：旗標唔寫入', () => {
    const state = placeAndComplete([override('EXAMPLE', { min: 1, max: 10 })], 5);
    expect(drugOrder(state).effectFlags).toBeUndefined();
    expect(flagsOf(state)).not.toContain('ppi.iv');
  });

  it('ACTIVE 但劑量超出常用範圍：走醫囑 AI，唔寫旗標', () => {
    const state = placeAndComplete([override('ACTIVE', { min: 1, max: 2 })], 5);
    expect(drugOrder(state).effectFlags).toBeUndefined();
    expect(flagsOf(state)).not.toContain('ppi.iv');
  });
});
