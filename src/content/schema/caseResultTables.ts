/**
 * case-results：只屬於某一個個案（case template）的檢驗數值與報告文字。
 * 不會寫入所有同診斷病人共用的 results 表。
 *
 * 取用次序：個案＋指定狀態 → 個案通用（state 為 '*'）→ 共用規則 → 明確顯示「資料不足」／「報告內容尚未設定（遊戲資料待補充）」。
 *
 * 數值生效時機：病人在「採樣當刻」處於 `state` 狀態，該列才生效；state 為 '*' 表示任何狀態。
 * 轉換狀態只會更換採樣時選用的列，不會清除已套用的治療修飾值（修飾值一律疊在個案數值之上）。
 *
 * 啟用：匯入工具只會寫入 INACTIVE。引擎只讀 ACTIVE 列；ACTIVE 必須同時為 REVIEWED，
 * 並通過 crossRefs 的接線檢查。
 */
import { z } from 'zod';
import { REVIEW_STATUSES } from './m2Tables';

export const CASE_RESULT_KINDS = ['ANALYTE', 'TEXT'] as const;
export const CASE_RESULT_ACTIVATIONS = ['INACTIVE', 'ACTIVE'] as const;
export const ANY_STATE = '*';

export const caseResultSchema = z
  .object({
    id: z.string().min(1),
    caseTemplateId: z.string().min(1),
    resultId: z.string().min(1),
    kind: z.enum(CASE_RESULT_KINDS),
    /** ANALYTE：results 內該項目的 id（例如 k）。TEXT 一律 null。 */
    analyte: z.string().min(1).nullable(),
    value: z.number().nullable(),
    unit: z.string().nullable(),
    /** TEXT：報告文字。 */
    text: z.string().min(1).nullable(),
    abnormal: z.boolean().nullable(),
    /** 個案 FSM 狀態；'*' ＝ 任何狀態。 */
    state: z.string().min(1),
    activation: z.enum(CASE_RESULT_ACTIVATIONS),
    reviewStatus: z.enum(REVIEW_STATUSES),
    note: z.string(),
  })
  .strict()
  .superRefine((row, ctx) => {
    if (row.kind === 'ANALYTE' && (row.analyte === null || row.value === null)) {
      ctx.addIssue({ code: 'custom', message: 'ANALYTE 必須有 analyte 與 value' });
    }
    if (row.kind === 'TEXT' && (row.text === null || row.analyte !== null || row.value !== null)) {
      ctx.addIssue({ code: 'custom', message: 'TEXT 必須有 text，且不可有 analyte／value' });
    }
  });

export type CaseResultInput = z.infer<typeof caseResultSchema>;
