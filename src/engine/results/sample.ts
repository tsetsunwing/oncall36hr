/**
 * 採樣當刻決定結果內容並凍結成快照（Order.sampleSnapshot）。
 *
 * 化驗數值次序：個案＋採樣狀態 → 個案通用 → 共用規則（病人儲存值、診斷／狀態表）→ 資料不足。
 * 報告文字次序：個案＋採樣狀態 → 個案通用 → 共用診斷規則 → 共用預設文字 → 未有可用報告。
 * 只讀 activation 為 ACTIVE 的 case-results 列；INACTIVE 列等同不存在。
 * 治療修飾值一律疊在數值之上，轉換狀態不會清除已套用的修飾值。
 */
import { labValueAt, readingForReport, roundTo } from '../case/labs';
import type { Patient } from '../case/patient';
import type { CaseResultRow, EngineTables, ResultItemRow, ResultRow } from '../case/tables';
import { patientTokens, vitalTokens } from '../chat/dialogue';
import type { SampleSnapshot } from '../orders/orderTypes';

export const ANY_STATE = '*';
export const INSUFFICIENT_DATA_TEXT = '資料不足';
export const NO_REPORT_TEXT = '未有可用報告';

type SampleLab = SampleSnapshot['labs'][string];
type SampleText = NonNullable<SampleSnapshot['text']>;

/** 屬於該個案、該檢查而且已啟用的列。 */
export function activeCaseRows(
  tables: EngineTables,
  caseTemplateId: string,
  resultId: string,
): CaseResultRow[] {
  return tables['case-results'].filter(
    (row) =>
      row.activation === 'ACTIVE' &&
      row.caseTemplateId === caseTemplateId &&
      row.resultId === resultId,
  );
}

function pickCaseRow(
  rows: readonly CaseResultRow[],
  match: (row: CaseResultRow) => boolean,
  state: string,
): { row: CaseResultRow; source: 'CASE_STATE' | 'CASE_GENERAL' } | undefined {
  const exact = rows.find((row) => match(row) && row.state === state);
  if (exact) return { row: exact, source: 'CASE_STATE' };
  const general = rows.find((row) => match(row) && row.state === ANY_STATE);
  return general ? { row: general, source: 'CASE_GENERAL' } : undefined;
}

function sharedLabValue(
  item: ResultItemRow,
  patient: Patient,
  state: string,
  t: number,
  seed: string,
  orderId: string,
): number | undefined {
  const reading = patient.visible.labs[item.id];
  if (!reading) {
    const fallback = diagnosisOrStateValue(item, patient, state);
    return fallback;
  }
  const adjusted = labValueAt(
    reading,
    patient.hidden.labModifiers,
    item.id,
    item.decimals,
    t,
    patient.hidden.fsm.flags,
  );
  if (adjusted === undefined) return undefined;
  return readingForReport(
    { value: adjusted, at: reading.at },
    item.decimals,
    `${seed}|${patient.id}|${item.id}|${orderId}`,
  );
}

function diagnosisOrStateValue(
  item: ResultItemRow,
  patient: Patient,
  state: string,
): number | undefined {
  for (const diagnosisId of patient.hidden.diagnosisIds) {
    const bucket = item.byDiagnosis?.[diagnosisId];
    if (!bucket) continue;
    const hit = bucket[state] ?? bucket[ANY_STATE];
    if (hit !== undefined) return hit;
  }
  return item.byState[state] ?? item.byState[ANY_STATE];
}

function resolveLab(
  item: ResultItemRow,
  rows: readonly CaseResultRow[],
  patient: Patient,
  state: string,
  t: number,
  seed: string,
  orderId: string,
): SampleLab | undefined {
  const hit = pickCaseRow(
    rows,
    (row) => row.kind === 'ANALYTE' && row.analyte === item.id && row.value !== null,
    state,
  );
  if (hit?.row.value != null) {
    const value = labValueAt(
      { value: hit.row.value, at: t },
      patient.hidden.labModifiers,
      item.id,
      item.decimals,
      t,
      patient.hidden.fsm.flags,
    );
    return { value: value ?? roundTo(hit.row.value, item.decimals), source: hit.source };
  }
  const shared = sharedLabValue(item, patient, state, t, seed, orderId);
  return shared === undefined ? undefined : { value: shared, source: 'SHARED' };
}

function resolveText(
  result: ResultRow,
  rows: readonly CaseResultRow[],
  patient: Patient,
  state: string,
): SampleText | undefined {
  const hit = pickCaseRow(
    rows,
    (row) => row.kind === 'TEXT' && row.text !== null && row.text !== '',
    state,
  );
  if (hit?.row.text != null) {
    return {
      source: hit.source,
      template: hit.row.text,
      abnormal: hit.row.abnormal ?? false,
    };
  }
  for (const diagnosisId of patient.hidden.diagnosisIds) {
    const bucket = result.textByDiagnosis?.[diagnosisId];
    if (!bucket) continue;
    const entry = bucket[state] ?? bucket[ANY_STATE];
    if (entry)
      return { source: 'SHARED_DIAGNOSIS', template: entry.text, abnormal: entry.abnormal };
  }
  if (result.sharedDefault === 'DISABLED') return undefined;
  const fallback = result.textByState[state] ?? result.textByState[ANY_STATE];
  return fallback
    ? { source: 'SHARED_DEFAULT', template: fallback.text, abnormal: fallback.abnormal }
    : undefined;
}

export function captureSample(
  patient: Patient,
  result: ResultRow,
  state: string,
  t: number,
  seed: string,
  orderId: string,
  tables: EngineTables,
): SampleSnapshot {
  const rows = activeCaseRows(tables, patient.hidden.caseTemplateId, result.id);
  const labs: SampleSnapshot['labs'] = {};
  if (result.kind === 'PANEL') {
    for (const item of result.items) {
      const lab = resolveLab(item, rows, patient, state, t, seed, orderId);
      if (lab) labs[item.id] = lab;
    }
  }
  return {
    sampledAt: t,
    state,
    labs,
    text: result.kind === 'REPORT' ? (resolveText(result, rows, patient, state) ?? null) : null,
    tokens: { ...vitalTokens(patient, tables), ...patientTokens(patient) },
  };
}
