/**
 * 化驗／檢查結果（T7）：order 完成（採樣／拍攝）後，按表內延遲排程報告；
 * 報告內容由 T7 按「採樣當刻」嘅 case 狀態查表產生，AI 只負責護士口頭通知（唔寫數值）。
 */
import { z } from 'zod';
import { pickByDiagnosisAndState } from '../case/labs';
import { captureSample, INSUFFICIENT_DATA_TEXT, REPORT_MISSING_TEXT } from './sample';

export { pickByDiagnosisAndState, INSUFFICIENT_DATA_TEXT, REPORT_MISSING_TEXT };
import { patientTokens, queueDialogue, type Beat } from '../chat/dialogue';
import { renderTemplate } from '../chat/tokens';
import type { PatientReport } from '../case/patient';
import type { OrderCatalogRow, ResultItemRow, ResultRow } from '../case/tables';
import { enqueue } from '../core/eventQueue';
import type { Reduction } from '../core/events';
import type { EngineContext, EngineModule } from '../core/module';
import type { GameState } from '../core/state';
import { updateOrderLog } from '../log/log';
import { composeOrderLabel } from '../orders/label';
import type { Order } from '../orders/orderTypes';

export const RESULT_REPORT_EVENT_KIND = 'RESULT_REPORT';

/** 採樣／拍攝完成：order 進入「等報告」，並排程報告時間 */
export function scheduleResultReport(
  state: GameState,
  orderId: string,
  sampledState: string,
  row: OrderCatalogRow,
  ctx: EngineContext,
): GameState {
  const order = state.orders[orderId];
  const result = ctx.tables.results.find((r) => r.id === row.resultId);
  if (!order || !result) return state;
  const patient = state.patients[order.patientId];
  if (!patient) return state;
  const sampleSnapshot = captureSample(
    patient,
    result,
    sampledState,
    state.clock.t,
    state.seed,
    order.id,
    ctx.tables,
  );
  const marked: Order = { ...order, resultStatus: 'PENDING', sampledState, sampleSnapshot };
  return {
    ...state,
    orders: { ...state.orders, [orderId]: marked },
    scheduler: enqueue(state.scheduler, {
      time: state.clock.t + result.reportDelaySec,
      kind: RESULT_REPORT_EVENT_KIND,
      payload: { orderId },
    }),
  };
}

function formatNumber(value: number, decimals: number): string {
  return value.toFixed(decimals);
}

function flagOf(value: number, item: ResultItemRow): 'H' | 'L' | null {
  if (value < item.ref.low) return 'L';
  if (value > item.ref.high) return 'H';
  return null;
}

/** 報告只讀採樣快照，不讀病人現時狀態；缺少快照一律當作資料不足。 */
export function buildReport(
  order: Order,
  result: ResultRow,
  label: string,
  t: number,
): PatientReport {
  const snapshot = order.sampleSnapshot;
  const base = {
    id: `rep:${order.id}`,
    orderId: order.id,
    resultId: result.id,
    label,
    reportedAt: t,
    sampledAt: snapshot?.sampledAt ?? t,
    reviewStatus: result.reviewStatus,
  };
  if (result.kind === 'PANEL') {
    const items = result.items.map((item) => {
      const refText = `${formatNumber(item.ref.low, item.decimals)}–${formatNumber(item.ref.high, item.decimals)}`;
      const lab = snapshot?.labs[item.id];
      if (!lab) {
        return {
          label: item.label,
          valueText: INSUFFICIENT_DATA_TEXT,
          refText,
          flag: null,
          basis: 'INSUFFICIENT' as const,
        };
      }
      return {
        label: item.label,
        valueText: `${formatNumber(lab.value, item.decimals)}${item.unit ? ` ${item.unit}` : ''}`,
        refText,
        flag: flagOf(lab.value, item),
        basis: lab.source === 'SHARED' ? ('SHARED' as const) : ('CASE' as const),
      };
    });
    return {
      ...base,
      kind: 'PANEL',
      abnormal: items.some((i) => i.flag !== null),
      items,
      text: null,
      source: null,
    };
  }
  const entry = snapshot?.text;
  return {
    ...base,
    kind: 'REPORT',
    abnormal: entry?.abnormal ?? false,
    items: [],
    text: entry ? renderTemplate(entry.template, snapshot.tokens) : REPORT_MISSING_TEXT,
    source: entry?.source ?? 'MISSING',
  };
}

/**
 * 報告內容狀態（報告已出之後才有意義；仍在等報告的 order 沒有報告物件）：
 * REVIEWED＝已審核內容；PROTOTYPE＝原型、未經審核（須顯示警告）；MISSING＝報告時間已到但遊戲缺少內容。
 */
export type ReportContentStatus = 'REVIEWED' | 'PROTOTYPE' | 'MISSING';

export function reportContentStatus(report: PatientReport): ReportContentStatus {
  if (report.kind === 'REPORT') {
    if (report.source === 'MISSING' || report.source === null) return 'MISSING';
    return report.source === 'SHARED_PROTOTYPE' ? 'PROTOTYPE' : 'REVIEWED';
  }
  return report.reviewStatus === 'REVIEWED' ? 'REVIEWED' : 'PROTOTYPE';
}

export function reportSummaryText(report: PatientReport): string {
  return report.kind === 'PANEL'
    ? report.items
        .map((item) => `${item.label} ${item.valueText}${item.flag ? ` ${item.flag}` : ''}`)
        .join('，')
    : (report.text ?? '');
}

/** 每個檢查只保留最近幾份報告，夠看走勢又唔會無限增長。 */
export const REPORTS_KEPT_PER_TEST = 5;

export function capReports(reports: readonly PatientReport[], resultId: string): PatientReport[] {
  const same = reports.filter((item) => item.resultId === resultId);
  if (same.length <= REPORTS_KEPT_PER_TEST) return [...reports];
  const drop = same.length - REPORTS_KEPT_PER_TEST;
  const dropped = new Set(same.slice(0, drop));
  return reports.filter((item) => !dropped.has(item));
}

export function handleResultReport(
  state: GameState,
  payload: unknown,
  ctx: EngineContext,
): Reduction {
  const parsed = z.object({ orderId: z.string() }).safeParse(payload);
  const order = parsed.success ? state.orders[parsed.data.orderId] : undefined;
  if (order?.resultStatus !== 'PENDING') return { state, effects: [] };
  const patient = state.patients[order.patientId];
  const row = ctx.tables['order-catalog'].find((r) => r.id === order.catalogId);
  const result = ctx.tables.results.find((r) => r.id === row?.resultId);
  if (!patient || !row || !result) return { state, effects: [] };

  const label = composeOrderLabel(row, order);
  const report = buildReport(order, result, label, state.clock.t);
  let next: GameState = {
    ...state,
    orders: { ...state.orders, [order.id]: { ...order, resultStatus: 'REPORTED' } },
    patients: {
      ...state.patients,
      [patient.id]: {
        ...patient,
        visible: {
          ...patient.visible,
          reports: capReports([...patient.visible.reports, report], report.resultId),
        },
      },
    },
  };
  next = updateOrderLog(next, order.id, { resultText: reportSummaryText(report) });

  // 缺內容不是臨床報告：護士不報「報告已出」，只給一則非臨床的資料缺口提示。
  if (reportContentStatus(report) === 'MISSING') {
    return {
      state: next,
      effects: [{ type: 'NOTICE', kind: 'REPORT_CONTENT_MISSING', tone: 'warn' }],
    };
  }

  const beat: Beat = {
    type: 'REPORT_LAB_READY',
    speaker: 'NURSE',
    labelToken: 'order.1.label',
    abnormal: report.abnormal,
  };
  const queued = queueDialogue(
    next,
    {
      patientId: patient.id,
      beats: [beat],
      tokens: { ...patientTokens(patient), 'order.1.label': label },
      addressed: [],
      resolvedOrder: { catalogId: order.catalogId, label },
    },
    ctx,
  );
  return queued
    ? { state: queued.state, effects: queued.effect ? [queued.effect] : [] }
    : { state: next, effects: [] };
}

export const resultsModule: EngineModule = {
  name: 'results',
  handleScheduled(state, event, ctx) {
    if (event.kind !== RESULT_REPORT_EVENT_KIND) return undefined;
    return handleResultReport(state, event.payload, ctx);
  },
};
