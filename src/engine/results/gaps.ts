/**
 * 缺口清單：列出遊戲中「報告時間已到卻缺少內容」與「只有原型內容」的檢查，
 * 讓缺少的臨床內容不會被默默略過。純函式，只讀內容表；結果依 id 排序，同一份內容必得同一份清單。
 * 解析規則與引擎共用 resolveReportText，清單與遊戲內實際顯示不會分叉。
 */
import type { CaseResultRow, EngineTables, ResultItemRow, ResultRow } from '../case/tables';
import { activeCaseRows, ANY_STATE, REPORT_MISSING_TEXT, resolveReportText } from './sample';

/** 共用層級：REVIEWED＝已審核共用報告；PROTOTYPE_BY_DIAGNOSIS＝只有綁定診斷的原型文字；MISSING＝沒有可確認適用的共用內容。 */
export type SharedReportStatus = 'REVIEWED' | 'PROTOTYPE_BY_DIAGNOSIS' | 'MISSING';

export interface ResultGap {
  resultId: string;
  label: string;
  kind: 'PANEL' | 'REPORT';
  reviewStatus: 'PENDING_CLINICAL_REVIEW' | 'REVIEWED';
  /** 引用此結果的醫囑目錄項目 */
  catalogIds: string[];
  /** REPORT 才有 */
  sharedStatus: SharedReportStatus | null;
  /** 有原型文字的診斷（須顯示原型警告） */
  prototypeDiagnoses: string[];
  /** PANEL：沒有基線值也沒有診斷／狀態數值的項目（顯示資料不足） */
  labItemsWithoutData: string[];
}

export type CaseOutcome = 'MISSING' | 'PROTOTYPE';

export interface CaseReportGap {
  resultId: string;
  state: string;
  outcome: CaseOutcome;
}

export interface CaseLabGap {
  resultId: string;
  itemId: string;
  state: string;
}

export interface CaseGap {
  caseTemplateId: string;
  diagnosisIds: string[];
  states: string[];
  /** 該個案、該狀態下報告文字缺少或只有原型內容的組合 */
  reports: CaseReportGap[];
  /** 該個案、該狀態下沒有任何數值來源的化驗項目 */
  labs: CaseLabGap[];
  /** 已有已審核個案專屬內容的結果數目 */
  caseSpecificResults: number;
}

export interface ReportGapSummary {
  orderableResults: number;
  reportResults: number;
  panelResults: number;
  sharedReviewed: number;
  sharedPrototypeByDiagnosis: number;
  sharedMissing: number;
  panelsWithoutData: number;
  cases: number;
  caseReportMissing: number;
  caseReportPrototype: number;
  caseLabMissing: number;
}

export interface ReportGapList {
  missingText: string;
  summary: ReportGapSummary;
  results: ResultGap[];
  cases: CaseGap[];
  /** 沒有任何醫囑指向、玩家不可能訂購的結果（仍列出，不略過） */
  unorderableResults: string[];
}

const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);

function sharedStatus(result: ResultRow): { status: SharedReportStatus; diagnoses: string[] } {
  const diagnoses = Object.keys(result.textByDiagnosis ?? {}).sort();
  if (result.reviewStatus === 'REVIEWED') return { status: 'REVIEWED', diagnoses: [] };
  return diagnoses.length > 0
    ? { status: 'PROTOTYPE_BY_DIAGNOSIS', diagnoses }
    : { status: 'MISSING', diagnoses: [] };
}

function itemHasShared(
  item: ResultItemRow,
  baselineIds: ReadonlySet<string>,
  diagnosisIds: readonly string[],
  state: string,
): boolean {
  if (baselineIds.has(item.id)) return true;
  for (const diagnosisId of diagnosisIds) {
    const bucket = item.byDiagnosis?.[diagnosisId];
    if (bucket && (bucket[state] !== undefined || bucket[ANY_STATE] !== undefined)) return true;
  }
  return item.byState[state] !== undefined || item.byState[ANY_STATE] !== undefined;
}

function caseHasLab(rows: readonly CaseResultRow[], itemId: string, state: string): boolean {
  return rows.some(
    (row) =>
      row.kind === 'ANALYTE' &&
      row.analyte === itemId &&
      row.value !== null &&
      (row.state === state || row.state === ANY_STATE),
  );
}

export function buildReportGapList(tables: EngineTables): ReportGapList {
  const catalogByResult = new Map<string, string[]>();
  for (const row of tables['order-catalog']) {
    if (!row.resultId) continue;
    const list = catalogByResult.get(row.resultId) ?? [];
    list.push(row.id);
    catalogByResult.set(row.resultId, list);
  }
  const baselineIds = new Set(tables['lab-baselines'].map((row) => row.id));
  const orderable = tables.results.filter((result) => catalogByResult.has(result.id)).sort(byId);

  const results: ResultGap[] = orderable.map((result) => {
    const shared = result.kind === 'REPORT' ? sharedStatus(result) : null;
    return {
      resultId: result.id,
      label: result.label,
      kind: result.kind,
      reviewStatus: result.reviewStatus,
      catalogIds: [...(catalogByResult.get(result.id) ?? [])].sort(),
      sharedStatus: shared?.status ?? null,
      prototypeDiagnoses: shared?.diagnoses ?? [],
      labItemsWithoutData:
        result.kind === 'PANEL'
          ? result.items
              .filter(
                (item) =>
                  !baselineIds.has(item.id) &&
                  Object.keys(item.byState).length === 0 &&
                  Object.keys(item.byDiagnosis ?? {}).length === 0,
              )
              .map((item) => item.id)
              .sort()
          : [],
    };
  });

  const fsms = new Map(tables['case-fsm'].map((row) => [row.id, row]));
  const cases: CaseGap[] = [...tables['case-templates']].sort(byId).map((template) => {
    const states = Object.keys(fsms.get(template.fsmId)?.states ?? {}).sort();
    const reports: CaseReportGap[] = [];
    const labs: CaseLabGap[] = [];
    let caseSpecificResults = 0;
    for (const result of orderable) {
      const rows = activeCaseRows(tables, template.id, result.id);
      if (rows.length > 0) caseSpecificResults += 1;
      for (const state of states) {
        if (result.kind === 'REPORT') {
          const text = resolveReportText(result, rows, template.diagnosisIds, state);
          if (!text) reports.push({ resultId: result.id, state, outcome: 'MISSING' });
          else if (text.source === 'SHARED_PROTOTYPE')
            reports.push({ resultId: result.id, state, outcome: 'PROTOTYPE' });
        } else {
          for (const item of result.items) {
            if (
              !caseHasLab(rows, item.id, state) &&
              !itemHasShared(item, baselineIds, template.diagnosisIds, state)
            ) {
              labs.push({ resultId: result.id, itemId: item.id, state });
            }
          }
        }
      }
    }
    return {
      caseTemplateId: template.id,
      diagnosisIds: [...template.diagnosisIds],
      states,
      reports,
      labs,
      caseSpecificResults,
    };
  });

  const reportResults = results.filter((r) => r.kind === 'REPORT');
  const summary: ReportGapSummary = {
    orderableResults: results.length,
    reportResults: reportResults.length,
    panelResults: results.length - reportResults.length,
    sharedReviewed: reportResults.filter((r) => r.sharedStatus === 'REVIEWED').length,
    sharedPrototypeByDiagnosis: reportResults.filter(
      (r) => r.sharedStatus === 'PROTOTYPE_BY_DIAGNOSIS',
    ).length,
    sharedMissing: reportResults.filter((r) => r.sharedStatus === 'MISSING').length,
    panelsWithoutData: results.filter((r) => r.labItemsWithoutData.length > 0).length,
    cases: cases.length,
    caseReportMissing: cases.reduce(
      (n, c) => n + c.reports.filter((r) => r.outcome === 'MISSING').length,
      0,
    ),
    caseReportPrototype: cases.reduce(
      (n, c) => n + c.reports.filter((r) => r.outcome === 'PROTOTYPE').length,
      0,
    ),
    caseLabMissing: cases.reduce((n, c) => n + c.labs.length, 0),
  };

  return {
    missingText: REPORT_MISSING_TEXT,
    summary,
    results,
    cases,
    unorderableResults: tables.results
      .filter((result) => !catalogByResult.has(result.id))
      .map((result) => result.id)
      .sort(),
  };
}

/**
 * 檢查清單本身是否完整：每個可訂購的結果都在清單內、每個個案都在清單內、統計與明細一致。
 * 傳回問題列表；空陣列＝清單完整，沒有任何項目被默默略過。
 */
export function checkReportGapList(tables: EngineTables, list: ReportGapList): string[] {
  const issues: string[] = [];
  const listed = new Set(list.results.map((r) => r.resultId));
  const referenced = new Set(
    tables['order-catalog'].flatMap((row) => (row.resultId ? [row.resultId] : [])),
  );
  for (const id of referenced) {
    if (!listed.has(id)) issues.push(`可訂購的結果 ${id} 未列入缺口清單`);
  }
  for (const row of tables['order-catalog']) {
    if (row.resultId && !tables.results.some((r) => r.id === row.resultId)) {
      issues.push(`醫囑 ${row.id} 指向不存在的結果 ${row.resultId}`);
    }
  }
  const listedCases = new Set(list.cases.map((c) => c.caseTemplateId));
  for (const template of tables['case-templates']) {
    if (!listedCases.has(template.id)) issues.push(`個案 ${template.id} 未列入缺口清單`);
  }
  const reportResults = list.results.filter((r) => r.kind === 'REPORT').length;
  if (list.summary.reportResults !== reportResults) issues.push('統計的報告類結果數目與明細不符');
  if (
    list.summary.sharedReviewed +
      list.summary.sharedPrototypeByDiagnosis +
      list.summary.sharedMissing !==
    list.summary.reportResults
  ) {
    issues.push('共用報告狀態分類加總與報告類結果數目不符');
  }
  return issues;
}

/** 純文字摘要（供命令列顯示）；順序固定。 */
export function formatReportGapList(list: ReportGapList): string {
  const s = list.summary;
  const lines: string[] = [
    '遊戲資料缺口清單（報告內容）',
    `缺少內容時，報告時間已到會顯示：${list.missingText}`,
    '',
    `可訂購的結果：${String(s.orderableResults)}（報告類 ${String(s.reportResults)}、化驗類 ${String(s.panelResults)}）`,
    `報告類共用狀態：已審核 ${String(s.sharedReviewed)}、只有綁定診斷的原型內容 ${String(s.sharedPrototypeByDiagnosis)}、缺少內容 ${String(s.sharedMissing)}`,
    `化驗類含沒有任何數值來源項目的報告：${String(s.panelsWithoutData)}`,
    `個案 ${String(s.cases)} 個：報告缺少 ${String(s.caseReportMissing)} 項（個案×狀態）、只有原型內容 ${String(s.caseReportPrototype)} 項、化驗資料不足 ${String(s.caseLabMissing)} 項`,
    '',
    '共用報告缺少內容（未有已審核共用報告，也沒有可確認適用的原型文字）：',
  ];
  for (const r of list.results.filter((x) => x.sharedStatus === 'MISSING')) {
    lines.push(`  - ${r.resultId}（${r.label}）← ${r.catalogIds.join('、')}`);
  }
  lines.push('', '只在特定診斷顯示原型內容（附原型警告）：');
  for (const r of list.results.filter((x) => x.sharedStatus === 'PROTOTYPE_BY_DIAGNOSIS')) {
    lines.push(`  - ${r.resultId}（${r.label}）：${r.prototypeDiagnoses.join('、')}`);
  }
  const labGaps = list.results.filter((r) => r.labItemsWithoutData.length > 0);
  if (labGaps.length > 0) {
    lines.push('', '化驗項目沒有任何數值來源：');
    for (const r of labGaps) lines.push(`  - ${r.resultId}：${r.labItemsWithoutData.join('、')}`);
  }
  lines.push('', '各個案缺口（報告缺少／原型內容／化驗資料不足）：');
  for (const c of list.cases) {
    const missing = c.reports.filter((r) => r.outcome === 'MISSING').length;
    const proto = c.reports.filter((r) => r.outcome === 'PROTOTYPE').length;
    lines.push(
      `  - ${c.caseTemplateId}：${String(missing)}／${String(proto)}／${String(c.labs.length)}（已審核個案專屬結果 ${String(c.caseSpecificResults)} 項）`,
    );
  }
  if (list.unorderableResults.length > 0) {
    lines.push('', `沒有醫囑指向的結果：${list.unorderableResults.join('、')}`);
  }
  return lines.join('\n');
}
