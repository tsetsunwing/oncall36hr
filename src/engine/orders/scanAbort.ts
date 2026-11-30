/**
 * 病人心臟停頓時，仍在進行中的離房影像檢查（CT 等）即時中止。
 *
 * 時間線有兩個不同的階段：
 * 1. 掃描階段：order 為 RUNNING，由下單到 completesAt，病人在放射科（awayOf）。
 * 2. 等報告階段：completesAt 到達後 order 變 DONE，影像已經取得，
 *    另有排程的 RESULT_REPORT 事件按 reportDelaySec 出報告。
 *
 * 停頓若發生在階段 1，影像並未完成：中止該 order，移除其完成事件，
 * 不會凍結樣本，亦不會出報告。停頓若發生在階段 2，order 已經是 DONE，
 * 這裏不會觸碰它，報告照常按時出。
 * 此處不看 MEWS 或任何分數，亦不禁止玩家下單。
 */
import type { EngineContext } from '../core/module';
import type { GameState } from '../core/state';
import { removeWhere } from '../core/eventQueue';
import { updateOrderLog } from '../log/log';
import { ORDER_COMPLETE_EVENT_KIND } from './eventKinds';

export const SCAN_ABORTED_ARREST_REASON = 'SCAN_ABORTED_ARREST';

function isForOrder(payload: unknown, orderId: string): boolean {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'orderId' in payload &&
    payload.orderId === orderId
  );
}

export function abortInProgressScans(
  state: GameState,
  patientId: string,
  ctx: EngineContext,
): GameState {
  const now = state.clock.t;
  let next = state;
  for (const order of Object.values(state.orders)) {
    if (order.patientId !== patientId || order.status !== 'RUNNING') continue;
    const row = ctx.tables['order-catalog'].find((item) => item.id === order.catalogId);
    if ((row?.leavesWardSec ?? 0) <= 0) continue;
    next = {
      ...next,
      orders: {
        ...next.orders,
        [order.id]: { ...order, status: 'CANCELLED', cancelledAt: now },
      },
      scheduler: removeWhere(
        next.scheduler,
        (event) => event.kind === ORDER_COMPLETE_EVENT_KIND && isForOrder(event.payload, order.id),
      ),
    };
    next = updateOrderLog(next, order.id, { reasonCode: SCAN_ABORTED_ARREST_REASON });
  }
  return next;
}
