/**
 * 靜脈輸液統一命名與 `fluid_complete` 達標判定。
 * 統一將 hartmann / hartmanns / Hartmann's 歸一化為 `lactated_ringer`。
 * `fluid_complete` 必須同時根據病例規則（液體、途徑、目標容量）及實際輸入量判定。
 */
import type { Order } from './orderTypes';
import { infusedVolumeMl } from './infusionVolume';

const FLUID_SOLUTION_ALIASES: Readonly<Record<string, string>> = {
  ns: 'ns',
  'normal saline': 'ns',
  'normal saline/ns': 'ns',
  '0.9% sodium chloride': 'ns',
  '0.9% nacl': 'ns',
  hartmann: 'lactated_ringer',
  hartmanns: 'lactated_ringer',
  "hartmann's": 'lactated_ringer',
  "hartmann's solution": 'lactated_ringer',
  rl: 'lactated_ringer',
  lactated_ringer: 'lactated_ringer',
  'lactated ringer': 'lactated_ringer',
  "lactated ringer's": 'lactated_ringer',
  'ringer lactate': 'lactated_ringer',
  d5: 'd5',
  '5% dextrose': 'd5',
  'dextrose 5%': 'd5',
  half: 'half',
  '0.45% nacl': 'half',
  'half saline': 'half',
  '2d1s': '2d1s',
};

export function normalizeFluidSolutionId(raw: string): string {
  const key = raw.trim().toLowerCase();
  return FLUID_SOLUTION_ALIASES[key] ?? key;
}

export interface FluidCompletionRule {
  readonly solutionRef: string;
  readonly route?: string | undefined;
  readonly volumeMl: number;
  readonly requireCompleted?: boolean | undefined;
}

export interface FluidCompletionEvaluation {
  readonly complete: boolean;
  readonly infusedMl: number;
  readonly targetMl: number;
  readonly normalizedSolutionRef: string;
  readonly hasCompletedOrder: boolean;
}

function bagInfusedMl(
  bag: NonNullable<Order['fluidBags']>[number],
  t: number,
): number {
  if (t <= bag.startAt) return 0;
  const span = bag.scheduledEndAt - bag.startAt;
  if (span <= 0) return bag.volumeMl;
  const end = Math.min(bag.endedAt ?? t, bag.scheduledEndAt);
  const elapsed = Math.max(0, end - bag.startAt);
  return bag.volumeMl * Math.min(1, elapsed / span);
}

/** 依病例規則與實際輸液進度／已滴入容量判定 `fluid_complete`。 */
export function evaluateFluidComplete(
  orders: readonly Order[],
  rule: FluidCompletionRule,
  t: number,
): FluidCompletionEvaluation {
  const targetSolution = normalizeFluidSolutionId(rule.solutionRef);
  const targetRoute = rule.route?.trim().toUpperCase();
  let infusedMl = 0;
  let hasCompletedOrder = false;

  for (const order of orders) {
    if (order.catalogId !== 'fluid.ns500' && order.catalogId !== 'fluid.maintenance') continue;
    if (targetRoute && (order.params.route ?? '').trim().toUpperCase() !== targetRoute) continue;

    if (order.catalogId === 'fluid.ns500') {
      const orderSol = normalizeFluidSolutionId(
        order.params.fluidRegimen?.solutions[0] ?? order.params.diluent ?? 'ns',
      );
      if (orderSol !== targetSolution) continue;
      if (order.status === 'DONE') {
        infusedMl += order.params.volumeMl ?? 500;
        hasCompletedOrder = true;
      }
      continue;
    }

    // fluid.maintenance: 按實際袋與滴入時間計算
    const bags = order.fluidBags ?? [];
    if (bags.length > 0) {
      let matchedAnyBag = false;
      for (const bag of bags) {
        if (normalizeFluidSolutionId(bag.solution) !== targetSolution) continue;
        matchedAnyBag = true;
        infusedMl += bagInfusedMl(bag, t);
        if (bag.status === 'COMPLETE') hasCompletedOrder = true;
      }
      if (matchedAnyBag && order.status === 'DONE') hasCompletedOrder = true;
    } else if (
      order.params.fluidRegimen?.solutions.some(
        (s) => normalizeFluidSolutionId(s) === targetSolution,
      )
    ) {
      infusedMl += infusedVolumeMl(order, t);
      if (order.status === 'DONE') hasCompletedOrder = true;
    }
  }

  const complete =
    infusedMl >= rule.volumeMl && (!rule.requireCompleted || hasCompletedOrder);

  return {
    complete,
    infusedMl,
    targetMl: rule.volumeMl,
    normalizedSolutionRef: targetSolution,
    hasCompletedOrder,
  };
}
