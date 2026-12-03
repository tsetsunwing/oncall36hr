import { z } from 'zod';
import { gateRecordSchema } from '../gate/gateTypes';
import { OBSERVE_PARAMETER_IDS } from './observeParameters';
import { OXYGEN_HUMIDIFICATION_IDS, OXYGEN_SPO2_TARGET_IDS } from './oxygen';

export const oxygenOrderMetaSchema = z
  .object({
    deviceId: z.string().min(1),
    spo2TargetId: z.enum(OXYGEN_SPO2_TARGET_IDS),
    spo2TargetRange: z
      .object({
        low: z.number().min(0).max(100),
        high: z.number().min(0).max(100),
        exclusiveMin: z.boolean().optional(),
      })
      .strict(),
    humidificationId: z.enum(OXYGEN_HUMIDIFICATION_IDS),
    venturiFio2Pct: z.number().min(21).max(100).optional(),
  })
  .strict();

export const SAMPLE_LAB_SOURCES = ['CASE_STATE', 'CASE_GENERAL', 'SHARED'] as const;
export const SAMPLE_TEXT_SOURCES = [
  'CASE_STATE',
  'CASE_GENERAL',
  'SHARED_REVIEWED',
  'SHARED_PROTOTYPE',
] as const;

/**
 * 採樣／拍攝完成當刻凍結的結果內容。報告出來時只讀這份快照，
 * 不再讀病人當時的狀態或治療修飾值，所以採樣後才做的治療只影響之後的樣本。
 */
export const sampleSnapshotSchema = z
  .object({
    sampledAt: z.number().int().min(0),
    state: z.string().min(1),
    /** 化驗項目 id → 已套用治療修飾值的數值。沒有可用數值的項目不在此列（報告顯示資料不足）。 */
    labs: z.record(
      z.string().min(1),
      z.object({ value: z.number(), source: z.enum(SAMPLE_LAB_SOURCES) }).strict(),
    ),
    /** 報告文字範本（未解析 token）。null＝沒有可用報告。 */
    text: z
      .object({
        source: z.enum(SAMPLE_TEXT_SOURCES),
        template: z.string().min(1),
        abnormal: z.boolean(),
      })
      .strict()
      .nullable(),
    tokens: z.record(z.string(), z.string()),
  })
  .strict();

export type SampleSnapshot = z.infer<typeof sampleSnapshotSchema>;

export const ORDER_STATUSES = [
  'PENDING_PARSE',
  'GATED',
  'QUEUED',
  'RUNNING',
  'DONE',
  'CANCELLED',
  'FAILED',
] as const;

export const orderSchema = z
  .object({
    id: z.string().min(1),
    patientId: z.string().min(1),
    catalogId: z.string().min(1),
    createdAt: z.number().int().min(0),
    startsAt: z.number().int().min(0),
    completesAt: z.number().int().min(0),
    status: z.enum(ORDER_STATUSES),
    source: z.enum(['MANUAL', 'QUICKWORD', 'AI_PARSED']),
    params: z
      .object({
        drugFormularyId: z.string().nullable(),
        dose: z.object({ value: z.number(), unit: z.string() }).strict().nullable(),
        route: z.string().nullable(),
        /** 彈窗填嘅頻次，例如 stat、TDS、Q4H。舊存檔冇呢欄。 */
        frequency: z.string().min(1).optional(),
        /** 按需用藥的原因；舊存檔沒有這欄。 */
        prnReason: z.string().min(1).max(120).optional(),
        fluidRegimen: z
          .object({
            solutions: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
            volumeMl: z.number().positive(),
            durationSeconds: z.number().int().positive(),
            maxBags: z.number().int().positive().optional(),
            maxDurationSeconds: z.number().int().positive().optional(),
            additive: z.string().trim().min(1).max(120).optional(),
          })
          .strict()
          .optional(),
        prnCondition: z
          .object({
            metric: z.enum(['PAIN', 'TEMPERATURE', 'AGITATION', 'NAUSEA']),
            comparison: z.enum(['>', '>=', '<', '<=', '=']),
            threshold: z.number(),
          })
          .strict()
          .optional(),
        /** x1–x3。舊存檔冇呢欄。 */
        times: z.number().int().min(1).max(3).optional(),
        /** 輸液速率。舊存檔冇呢欄。 */
        rate: z.object({ value: z.number(), unit: z.string() }).strict().optional(),
        concentration: z.string().min(1).max(120).optional(),
        diluent: z.string().min(1).max(120).optional(),
        volumeMl: z.number().positive().optional(),
        infuseOverMinutes: z.number().positive().optional(),
        /** 未收錄藥物的顯示藥名。舊存檔冇呢欄。目錄醫囑不用。 */
        drugName: z.string().min(1).optional(),
        /** 選單寫下的短標籤。有這欄時行動記錄與護士確認用它，不用目錄長名。舊存檔沒有。 */
        summary: z.string().min(1).optional(),
        /** 外科引流位置，由玩家填寫。舊存檔沒有。 */
        site: z.string().min(1).optional(),
        /** 觀察面板結構化記錄：檢查哪個參數、單次或監測及間距。舊存檔沒有。 */
        observation: z
          .object({
            parameter: z.enum(OBSERVE_PARAMETER_IDS),
            mode: z.enum(['once', 'monitor']),
            interval: z.enum(['q15min', 'continuous']).optional(),
          })
          .strict()
          .optional(),
        /** 結構化氧氣醫囑（設定目標、加濕、裝置）。舊存檔沒有此欄，靠 migration/相容層處理。 */
        oxygen: oxygenOrderMetaSchema.optional(),
      })
      .strict(),
    /**
     * 類別表或效果類別加在狀態機基線上的變化。
     * 只含收縮壓、心率、呼吸、體溫。舊存檔冇呢欄。
     */
    effectPreset: z
      .object({
        sbp: z.number(),
        hr: z.number(),
        rr: z.number(),
        temp: z.number(),
      })
      .strict()
      .optional(),
    /** ACTIVE 覆寫藥物嘅 sets_flags；完成醫囑時寫入病人狀態機。舊存檔冇呢欄。 */
    effectFlags: z.array(z.string().min(1)).optional(),
    /** Explicit nurse administration history; omitted for legacy orders. */
    administrations: z
      .array(
        z
          .object({
            orderId: z.string().min(1),
            patientId: z.string().min(1),
            scheduledAt: z.number().int().min(0),
            status: z.enum(['PLANNED', 'INFUSING', 'GIVEN', 'CANCELLED']),
            startedAt: z.number().int().min(0).optional(),
            stoppedAt: z.number().int().min(0).optional(),
            givenAt: z.number().int().min(0).nullable(),
          })
          .strict(),
      )
      .optional(),
    fluidBags: z
      .array(
        z
          .object({
            index: z.number().int().min(0),
            solution: z.string().min(1),
            additive: z.string().optional(),
            volumeMl: z.number().positive(),
            startAt: z.number().int().min(0),
            scheduledEndAt: z.number().int().min(0),
            endedAt: z.number().int().min(0).nullable(),
            status: z.enum(['INFUSING', 'COMPLETE', 'STOPPED']),
          })
          .strict(),
      )
      .optional(),
    prnAssessments: z
      .array(
        z
          .object({
            at: z.number().int().min(0),
            observed: z.number().nullable(),
            outcome: z.enum(['INVALID', 'UNKNOWN', 'NOT_MET', 'INTERVAL', 'INFUSING', 'ELIGIBLE']),
          })
          .strict(),
      )
      .optional(),
    executor: z.string().nullable(),
    executorKind: z.enum(['NURSE', 'SUBORDINATE', 'PLAYER']).nullable(),
    /** 取消時間；KEEP_PARTIAL 按（取消－開始）／總時長保留效果 */
    cancelledAt: z.number().int().min(0).nullable(),
    /** 化驗／檢查：PENDING＝已完成採樣／拍攝，等報告；REPORTED＝報告已出 */
    resultStatus: z.enum(['PENDING', 'REPORTED']).nullable(),
    /** 採樣當刻嘅 case FSM 狀態：報告內容按呢個狀態查 T7（報告出嚟時病情可能已變） */
    sampledState: z.string().nullable(),
    /** 採樣完成時寫入；報告只讀這份快照。尚未採樣為 undefined。 */
    sampleSnapshot: sampleSnapshotSchema.optional(),
    gate: gateRecordSchema.nullable(),
  })
  .strict();

export type Order = z.infer<typeof orderSchema>;
export type OrderStatus = Order['status'];

/** 仍然可以取消嘅狀態（S-6：暫停時亦可取消） */
export const CANCELLABLE_STATUSES: readonly OrderStatus[] = [
  'PENDING_PARSE',
  'GATED',
  'QUEUED',
  'RUNNING',
];
