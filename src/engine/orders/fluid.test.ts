import { describe, expect, it } from 'vitest';
import type { Order } from './orderTypes';
import { evaluateFluidComplete, normalizeFluidSolutionId } from './fluid';

function fluidOrder(patch: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    patientId: 'p1',
    catalogId: 'fluid.maintenance',
    params: {
      drugFormularyId: null,
      dose: { value: 500, unit: 'mL' },
      route: 'IV Infusion',
      rate: { value: 500, unit: 'mL/hr' },
      volumeMl: 500,
      infuseOverMinutes: 60,
      fluidRegimen: {
        solutions: ['lactated_ringer'],
        volumeMl: 500,
        durationSeconds: 3600,
      },
    },
    source: 'QUICKWORD',
    createdAt: 0,
    startsAt: 0,
    completesAt: 3600,
    status: 'RUNNING',
    fluidBags: [
      {
        index: 0,
        solution: 'lactated_ringer',
        volumeMl: 500,
        startAt: 0,
        scheduledEndAt: 3600,
        endedAt: null,
        status: 'INFUSING',
      },
    ],
    executor: null,
    executorKind: null,
    cancelledAt: null,
    resultStatus: null,
    sampledState: null,
    gate: null,
    ...patch,
  };
}

describe('輸液別名正規化與 fluid_complete 實際輸注判定', () => {
  it("把 Hartmann / Hartmanns / Hartmann's 統一正規化為 lactated_ringer", () => {
    expect(normalizeFluidSolutionId('Hartmann')).toBe('lactated_ringer');
    expect(normalizeFluidSolutionId("Hartmann's")).toBe('lactated_ringer');
    expect(normalizeFluidSolutionId('hartmanns')).toBe('lactated_ringer');
    expect(normalizeFluidSolutionId('lactated_ringer')).toBe('lactated_ringer');
    expect(normalizeFluidSolutionId('NS')).toBe('ns');
  });

  it('僅下單但未開始或輸注量不足時 fluid_complete 不達標，實際輸注達標後才通過', () => {
    const rule = {
      solutionRef: 'lactated_ringer',
      route: 'IV Infusion',
      volumeMl: 500,
      requireCompleted: true,
    } as const;

    const pending = fluidOrder({
      status: 'QUEUED',
      fluidBags: [],
    });
    expect(evaluateFluidComplete([pending], rule, 3600)).toMatchObject({
      complete: false,
      infusedMl: 0,
      hasCompletedOrder: false,
    });

    const halfWay = fluidOrder({ status: 'RUNNING' });
    expect(evaluateFluidComplete([halfWay], rule, 1800)).toMatchObject({
      complete: false,
      infusedMl: 250,
      hasCompletedOrder: false,
    });

    const completed = fluidOrder({
      status: 'DONE',
      fluidBags: [
        {
          index: 0,
          solution: 'lactated_ringer',
          volumeMl: 500,
          startAt: 0,
          scheduledEndAt: 3600,
          endedAt: 3600,
          status: 'COMPLETE',
        },
      ],
    });
    expect(evaluateFluidComplete([completed], rule, 3600)).toMatchObject({
      complete: true,
      infusedMl: 500,
      hasCompletedOrder: true,
    });

    const legacyHartmannOrder = fluidOrder({
      status: 'DONE',
      fluidBags: [
        {
          index: 0,
          solution: "Hartmann's",
          volumeMl: 500,
          startAt: 0,
          scheduledEndAt: 3600,
          endedAt: 3600,
          status: 'COMPLETE',
        },
      ],
    });
    expect(evaluateFluidComplete([legacyHartmannOrder], rule, 3600).complete).toBe(true);
  });

  it('輸液溶液與情境規則不符時失敗', () => {
    const nsBolus = fluidOrder({
      catalogId: 'fluid.ns500',
      status: 'DONE',
      fluidBags: undefined,
      params: {
        drugFormularyId: null,
        dose: { value: 500, unit: 'mL' },
        route: 'IV',
        volumeMl: 500,
        infuseOverMinutes: 15,
      },
    });
    expect(
      evaluateFluidComplete([nsBolus], { solutionRef: 'lactated_ringer', volumeMl: 500 }, 1000)
        .complete,
    ).toBe(false);
    expect(
      evaluateFluidComplete([nsBolus], { solutionRef: 'NS', volumeMl: 500 }, 1000).complete,
    ).toBe(true);
  });
});
